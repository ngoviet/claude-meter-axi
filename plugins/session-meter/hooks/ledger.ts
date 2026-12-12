// Sổ số liệu: mọi con số của phiên đi qua đây, các phần vẽ chỉ đọc.
//   meter   lượt, tốc độ, chi phí (sổ của engine), context, ước tính chính/subagent (G)
//   agents  từng subagent: model, context, token, chi phí ước tính, thời gian
//   now     mốc giờ cho đồng hồ của khung, nhích mỗi giây khi có agent chạy
import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import type { Agent, Meter } from '../types'
import { refreshWindows } from './limits'
import { METER0 } from './initial'
import { OPT } from './opts'
import { contextOf, mainWriteMult, priceOf, tokensOf } from './price'
import type { Usage } from './price'

const meter = atom({ plugin: 'session-meter', key: 'meter' } as const, METER0)
const agents = atom({ plugin: 'session-meter', key: 'agents' } as const, [] as Agent[])
const now = atom({ plugin: 'session-meter', key: 'now' } as const, 0)

/** Giữ tối đa chừng này agent. */
const KEEP_AGENTS = 200

/** Tốc độ chỉ đo câu trả lời đủ dài và đủ lâu; ngoài khoảng này là nhiễu. */
const SPEED_MIN_TOKENS = 20
const SPEED_MIN_SECONDS = 0.5
const SPEED_MAX = 1000

/**
 * Phiên vừa mở (hoặc mở lại bằng --resume): lấy chi phí đã có làm mốc, để /spend không tính
 * lại vào hôm nay số tiền của các ngày trước. Nạp lại mod thì state còn nguyên nên bỏ qua.
 */
export async function primeMeter($: EngineInterface): Promise<void> {
  const total = (await $.session.usage()).cost?.usd ?? 0
  await update($, meter, p => (p.turn === 0 && p.totalUsd === 0 && total > 0 ? { ...p, totalUsd: total, usdAtTurn: total } : p))
}

/** Lượt mới của luồng chính. Trả phần chi phí phát sinh từ lần đọc trước, cho /spend. */
export async function beginTurn($: EngineInterface): Promise<number> {
  // Số đã biết TRƯỚC khi hỏi sổ, để phân biệt sổ engine đặt lại với bản đọc đến muộn.
  const known = (await read($, meter)).totalUsd
  const total = (await $.session.usage()).cost?.usd ?? 0
  // Phần tăng tính ngay trong update: nhiều hook chạy chồng nhau không cùng cộng một khoản.
  let gained = 0
  await update($, meter, p => {
    // Thấp hơn cả `known`: engine đã đặt lại sổ, nhận số mới. Còn lại, số thấp hơn p.totalUsd là
    // bản đọc cũ (hook khác vừa ghi số mới hơn); nhận nó thì /spend tính phần đó hai lần.
    const latest = total < known ? total : Math.max(total, p.totalUsd)
    gained = Math.max(0, latest - p.totalUsd)
    return { ...p, turn: p.turn + 1, totalUsd: latest, usdAtTurn: latest, turnUsd: 0 }
  })
  return gained
}

/** Ghi tốc độ của một câu trả lời nếu phép đo đáng tin. */
export async function noteSpeed($: EngineInterface, outputTokens: number, seconds: number): Promise<void> {
  if (outputTokens < SPEED_MIN_TOKENS || seconds < SPEED_MIN_SECONDS) return
  const speed = Math.round(outputTokens / seconds)
  if (speed > SPEED_MAX) return
  if ((await read($, meter)).speed !== speed) await update($, meter, p => ({ ...p, speed }))
}

/** Một request của luồng chính: cộng chi phí ước tính (chỉ để chia G). */
export async function noteMainRequest($: EngineInterface, model: string, u: Usage): Promise<void> {
  const usd = priceOf(model, u, mainWriteMult(), true)
  if (usd > 0) await update($, meter, p => ({ ...p, mainEst: p.mainEst + usd }))
}

/**
 * Đọc lại sổ của engine (chi phí, context, hạn mức); chỉ ghi state khi số đổi. Trả phần chi
 * phí tăng thêm từ lần đọc trước.
 */
export async function syncUsage($: EngineInterface): Promise<number> {
  const u = await $.session.usage()
  const total = u.cost?.usd ?? 0
  await refreshWindows($, u.rateLimits, u.startedAt)
  let gained = 0
  await update($, meter, p => {
    // Sổ của engine chỉ tăng; số nhỏ hơn là bản đọc cũ đến muộn, bỏ qua.
    const latest = Math.max(total, p.totalUsd)
    gained = latest - p.totalUsd
    const context = u.context.percent ?? p.context
    const turnUsd = p.turn > 0 ? latest - p.usdAtTurn : null
    return latest === p.totalUsd && context === p.context && turnUsd === p.turnUsd ? p : { ...p, totalUsd: latest, context, turnUsd }
  })
  return gained
}

/** Phần chi phí ước tính do subagent, 0..100; null khi chưa có subagent nào tốn tiền. */
export const agentShare = (m: Meter): number | null => {
  const all = m.mainEst + m.agentEst
  return m.agentEst > 0 && all > 0 ? Math.round((m.agentEst / all) * 100) : null
}

// --- subagent

const sameTask = (a: string, b: string): boolean => {
  const k = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
  return a !== '' && k(a) === k(b)
}

export async function agentStarted(
  $: EngineInterface,
  s: { agentId?: string; toolUseId: string; type: string; description: string; model: string },
): Promise<void> {
  const at = await $.clock.now()
  await update($, agents, list => {
    const repeat = 1 + list.filter(a => sameTask(s.description, a.description)).length
    const agent: Agent = {
      id: s.agentId ?? s.toolUseId,
      agentId: s.agentId,
      toolUseId: s.toolUseId,
      type: s.type,
      description: s.description,
      model: s.model,
      status: 'running',
      startedAt: at,
      contextTokens: 0,
      contextMax: contextOf(s.model),
      tokens: 0,
      usd: 0,
      requests: 0,
      repeat,
    }
    const kept = list.filter(a => a.id !== agent.id)
    kept.push(agent)
    return kept.length > KEEP_AGENTS ? kept.slice(kept.length - KEEP_AGENTS) : kept
  })
  await update($, now, () => at)
}

export async function agentRequest($: EngineInterface, agentId: string, model: string, effort: string | undefined, u: Usage): Promise<void> {
  const usd = priceOf(model, u, OPT.agentWriteMult, true)
  const size = tokensOf(u)
  await update($, agents, list =>
    list.map(a =>
      a.agentId === agentId
        ? { ...a, model, effort: effort ?? a.effort, status: 'running', endedAt: undefined, contextTokens: size, contextMax: contextOf(model), tokens: a.tokens + size, usd: a.usd + usd, requests: a.requests + 1 }
        : a,
    ),
  )
  if (usd > 0) await update($, meter, p => ({ ...p, agentEst: p.agentEst + usd }))
}

/** Agent xong. Agent chưa có request nào được tính theo usage tổng của lượt nó (nếu có). */
export async function agentEnded($: EngineInterface, agentId: string, ok: boolean, total: (Usage & { model?: string }) | null): Promise<void> {
  const at = await $.clock.now()
  let extra = 0
  await update($, agents, list =>
    list.map(a => {
      if (a.agentId !== agentId) return a
      const done: Agent = { ...a, status: ok ? 'done' : 'failed', endedAt: at }
      if (a.requests > 0 || total === null) return done
      const model = total.model || a.model
      const usd = priceOf(model, total, OPT.agentWriteMult, false)
      extra = usd
      return { ...done, model, tokens: tokensOf(total), usd }
    }),
  )
  if (extra > 0) await update($, meter, p => ({ ...p, agentEst: p.agentEst + extra }))
  await update($, now, () => at)
}

/** Mỗi giây: nhích mốc giờ khi có agent đang chạy, để đồng hồ trong khung chạy. */
export async function tickAgents($: EngineInterface): Promise<void> {
  if ((await read($, agents)).some(a => a.status === 'running')) {
    const at = await $.clock.now()
    await update($, now, () => at)
  }
}
