// Sổ số liệu: mọi con số của phiên đi qua đây, các phần vẽ chỉ đọc.
//   meter   lượt, tốc độ, chi phí (sổ của engine), context, phần của subagent (G)
//   agents  từng subagent: model, context, token, chi phí, thời gian
//   now     mốc giờ cho đồng hồ của khung, nhích mỗi giây khi có agent chạy
import { atom, read, update } from 'claude-code'
import type { AgentInfo, EngineInterface, SessionUsage } from 'claude-code'

import type { Agent, Meter } from '../types'
import { followCache } from './cache'
import { METER0 } from './initial'
import { refreshWindows } from './limits'
import { contextOf, priceOf, tokensOf } from './price'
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
 * Đánh số các lần hỏi sổ. Nhiều hook chạy chồng nhau nên câu trả lời của lần hỏi trước có thể được
 * xử lý sau câu của lần hỏi sau; câu muộn đó bị bỏ, nếu không thì số lùi lại và /spend tính một khoản
 * hai lần. Không xếp hàng các lần hỏi: một lần bị treo sẽ giữ mọi subagent lại.
 */
let asked = 0
let answered = 0

async function askLedger($: EngineInterface): Promise<{ u: SessionUsage; isLate: () => boolean }> {
  const mine = ++asked
  const u = await $.session.usage()
  answered = Math.max(answered, mine)
  return { u, isLate: () => mine < answered }
}

/**
 * Meter theo đúng phiên mà sổ thuộc về. /clear, /resume và /branch đổi phiên ngay trong tiến trình:
 * engine xoá $.state, tráo sổ và không phát session.start, nên nhận ra bằng startedAt. Số đã có trong
 * sổ vừa thấy là tiền của những lần mở trước: chỉ làm mốc, không ghi vào hôm nay.
 */
const forSession = (p: Meter, u: SessionUsage): Meter => {
  if (p.startedAt === u.startedAt) return p
  const usd = u.cost?.usd ?? 0
  // startedAt 0 là state mới tinh: giữ số lượt, vì beginTurn có thể đã đếm trước câu trả lời này.
  return { ...(p.startedAt ? METER0 : p), startedAt: u.startedAt, startUsd: usd, totalUsd: usd, usdAtTurn: usd, agentUsd: 0 }
}

/** Lượt mới của luồng chính. Trả phần chi phí phát sinh từ lần đọc trước, cho /spend. */
export async function beginTurn($: EngineInterface): Promise<number> {
  const { u, isLate } = await askLedger($)
  // Phần tăng tính ngay trong update: nhiều hook chạy chồng nhau không cùng cộng một khoản.
  let gained = 0
  await update($, meter, p => {
    const m = isLate() ? p : forSession(p, u)
    // Thấp hơn số đã biết mà không phải câu trả lời muộn: engine đã đặt lại sổ, nhận số mới.
    const total = isLate() ? m.totalUsd : (u.cost?.usd ?? m.totalUsd)
    gained = Math.max(0, total - m.totalUsd)
    return { ...m, turn: m.turn + 1, totalUsd: total, usdAtTurn: total, turnUsd: 0 }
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

/**
 * Đọc lại sổ của engine (chi phí, context, hạn cache, hạn mức); chỉ ghi state khi số đổi. Trả phần
 * chi phí tăng thêm từ lần đọc trước.
 */
export async function syncUsage($: EngineInterface): Promise<number> {
  const { u, isLate } = await askLedger($)
  let gained = 0
  // Chi phí trước, mọi thứ phải chờ thêm để sau: phiên có thể tắt giữa chừng.
  await update($, meter, p => {
    gained = 0
    // Câu trả lời muộn chỉ còn đúng về chi phí (chỉ tăng), và chỉ khi sổ đó vẫn là của phiên này.
    const late = isLate()
    if (late && p.startedAt !== u.startedAt) return p
    const m = forSession(p, u)
    const total = Math.max(u.cost?.usd ?? 0, m.totalUsd)
    gained = total - m.totalUsd
    const context = late ? m.context : (u.context.percent ?? null)
    const turnUsd = m.turn > 0 ? total - m.usdAtTurn : null
    return m === p && total === p.totalUsd && context === p.context && turnUsd === p.turnUsd ? p : { ...m, totalUsd: total, context, turnUsd }
  })
  if (!isLate()) {
    try {
      await followCache($, u.promptCache)
      await refreshWindows($, u.rateLimits, u.startedAt, isLate)
    } catch {
      // Khoản tăng đã nằm trong meter: để lỗi ở đây thoát ra thì /spend mất khoản đó.
    }
  }
  return gained
}

/** Phần chi phí do subagent kể từ khi mod theo dõi phiên, 0..100; null khi chưa có subagent nào tốn tiền. */
export const agentShare = (m: Meter): number | null => {
  const spent = m.totalUsd - m.startUsd
  return m.agentUsd > 0 && spent > 0 ? Math.min(100, Math.round((m.agentUsd / spent) * 100)) : null
}

// --- subagent

/** Có thể còn agent đang chạy. tickAgents thấy hết thì thôi đọc danh sách mỗi giây, tới agent kế. */
let mayRun = true

/** Những gì engine ghi về agent này; null khi nó không liệt kê (agent của workflow, nhánh nội bộ). */
async function infoOf($: EngineInterface, agentId: string): Promise<AgentInfo | null> {
  return (await $.agent.list().catch(() => [])).find(a => a.id === agentId) ?? null
}

const sameTask = (a: string, b: string): boolean => {
  const k = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
  return a !== '' && k(a) === k(b)
}

export async function agentStarted(
  $: EngineInterface,
  s: { agentId?: string; toolUseId: string; type: string; description: string; model: string },
): Promise<void> {
  const at = await $.clock.now()
  const id = s.agentId ?? s.toolUseId
  await update($, agents, list => {
    // Agent cũ được đánh thức (SendMessage) giữ mã của nó: giữ số đã cộng và lệnh gọi đầu, đồng hồ
    // chạy tiếp từ thời gian đã chạy chứ không tính lúc nghỉ.
    if (list.some(a => a.id === id)) {
      return list.map(a => (a.id === id ? { ...a, status: 'running', startedAt: at - ((a.endedAt ?? at) - a.startedAt), endedAt: undefined } : a))
    }
    const agent: Agent = {
      id,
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
      repeat: 1 + list.filter(a => sameTask(s.description, a.description)).length,
    }
    return [...list, agent].slice(-KEEP_AGENTS)
  })
  // Sau khi ghi, không phải trước: một nhịp đồng hồ đang đọc danh sách cũ không đè được lên.
  mayRun = true
  await update($, now, () => at)
}

async function addAgentUsd($: EngineInterface, usd: number): Promise<void> {
  if (usd !== 0) await update($, meter, p => ({ ...p, agentUsd: p.agentUsd + usd }))
}

export async function agentRequest($: EngineInterface, agentId: string, model: string, effort: string | undefined, u: Usage): Promise<void> {
  const info = await infoOf($, agentId)
  const estimate = priceOf(model, u, true)
  const size = tokensOf(u)
  let gained = estimate
  await update($, agents, list => {
    gained = estimate
    return list.map(a => {
      if (a.agentId !== agentId) return a
      const usd = info?.cost?.usd ?? a.usd + estimate
      gained = usd - a.usd
      return { ...a, model, effort: effort ?? a.effort, status: 'running', endedAt: undefined, contextTokens: size, contextMax: info?.contextWindowSize ?? contextOf(model), tokens: a.tokens + size, usd, requests: a.requests + 1 }
    })
  })
  mayRun = true
  await addAgentUsd($, gained)
}

/** Agent xong. Agent chưa có request nào được tính theo usage tổng của lượt nó (nếu có). */
export async function agentEnded($: EngineInterface, agentId: string, ok: boolean, total: (Usage & { model?: string }) | null): Promise<void> {
  const at = await $.clock.now()
  const info = await infoOf($, agentId)
  let gained = 0
  await update($, agents, list => {
    gained = 0
    return list.map(a => {
      if (a.agentId !== agentId) return a
      const unseen = a.requests === 0 ? total : null
      const model = unseen?.model || a.model
      const usd = info?.cost?.usd ?? (unseen ? priceOf(model, unseen, false) : a.usd)
      gained = usd - a.usd
      return { ...a, status: ok ? 'done' : 'failed', endedAt: at, model, tokens: unseen ? tokensOf(unseen) : a.tokens, usd }
    })
  })
  await addAgentUsd($, gained)
  await update($, now, () => at)
}

/** Mỗi giây: nhích mốc giờ khi có agent đang chạy, để đồng hồ trong khung chạy. */
export async function tickAgents($: EngineInterface): Promise<void> {
  if (!mayRun) return
  mayRun = (await read($, agents)).some(a => a.status === 'running')
  if (!mayRun) return
  const at = await $.clock.now()
  await update($, now, () => at)
}
