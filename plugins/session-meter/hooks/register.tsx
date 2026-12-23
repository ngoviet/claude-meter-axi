// session-meter: nối hook của engine với các module. Mỗi phần nằm ở tệp riêng:
//   opts.ts    tuỳ chọn            text.ts    chữ en/vi/ru/he     fmt.ts     định dạng
//   price.ts   bảng giá            ledger.ts  sổ số liệu          limits.ts  A: hạn mức
//   token.ts   B: /token           spend.ts   C: /spend           alerts.ts  D: cảnh báo
//   notify.ts  E: thông báo        cache.ts   đếm ngược cache     art.ts     hình vẽ
//   band.tsx   thanh               panel.tsx  khung Agents        row.tsx    F: dòng dưới Agent
//   hud.ts     lệnh /hud           initial.ts giá trị đầu của state
//   statusline.ts  xuống dòng cho status line khi terminal hẹp
import type { EngineInterface, Register } from 'claude-code'

import { checkAlerts } from './alerts'
import { drawBand } from './band'
import { isBusy, setBusy, tickCache } from './cache'
import { hudCommand } from './hud'
import { agentEnded, agentRequest, agentStarted, beginTurn, noteSpeed, syncUsage, tickAgents } from './ledger'
import { OPT, PANE_ID, readOptions } from './opts'
import { autoOpenPanel, drawPanel } from './panel'
import { drawAgentRow } from './row'
import { drawStatusLine } from './statusline'
import { KEEP_DAYS, saveSpend, spendReport, unsaved } from './spend'
import { pickLanguage } from './text'
import { countRequest, tokenCommand } from './token'

/**
 * Cộng vào phần chi phí chưa ghi của /spend. Phải lấy số trước rồi mới cộng: viết
 * `unsaved.usd += await f()` đọc unsaved.usd trước khi chờ, nên các hook chạy chồng nhau ghi đè
 * phần của nhau (test "overlapping steps" bắt được).
 */
const bank = (usd: number): void => {
  unsaved.usd += usd
}

/** Sổ số liệu không bao giờ được làm hỏng một lượt hay một lần gọi agent: lỗi của nó bị nuốt. */
const quietly = async (work: () => Promise<unknown>): Promise<void> => {
  try {
    await work()
  } catch {
    // Bỏ qua: thiếu một số đo còn hơn chặn công việc của người dùng.
  }
}

/** Giây giữa hai lần đọc lại sổ khi không có lượt nào chạy. */
const IDLE_SYNC_S = 15
let ticks = 0

/**
 * Mỗi giây. Lúc nghỉ không hook nào phát, nên lâu lâu tự đọc lại sổ: thấy hạn mức phiên khác vừa ghi,
 * context vừa thu lại, và ghi khoản tiền phát sinh ngoài lượt (/compact, subagent chạy nền).
 */
async function tick($: EngineInterface): Promise<void> {
  await tickCache($)
  await tickAgents($)
  if (++ticks % IDLE_SYNC_S !== 0 || (await isBusy($))) return
  bank(await syncUsage($))
  await saveSpend($)
}

export const register: Register = (on, options) => {
  readOptions(options)

  on('session.start', async ($, e, next) => {
    const started = await next(e)
    OPT.lang = await pickLanguage($)
    // Lần đọc đầu lấy số đã có trong sổ làm mốc (phiên mở lại bằng --resume).
    await quietly(async () => bank(await syncUsage($)))
    await $.command.register({ name: 'hud', description: 'session-meter: show or hide the band; panel, open, demo <minutes>, width' })
    await $.command.register({ name: 'token', description: 'Measure a task: start [label], stop, or no argument for the running count' })
    await $.command.register({ name: 'spend', description: 'Cost per day and per project: /spend [days], default 7' })
    $.clock.every(1000, () => quietly(() => tick($)))
    return started
  })

  on('session.end', async ($, e, next) => {
    // Đọc sổ lần cuối: tiền phát sinh sau lượt cuối (vd /compact) chưa hook nào thấy.
    await quietly(async () => bank(await syncUsage($)))
    await quietly(() => saveSpend($))
    return next(e)
  })

  on('command.run', { command: 'hud' }, async ($, e) => ({ text: await hudCommand($, e.args ?? '') }))
  on('command.run', { command: 'token' }, async ($, e) => ({ text: await tokenCommand($, e.args ?? '') }))
  on('command.run', { command: 'spend' }, async ($, e) => {
    await quietly(() => saveSpend($))
    const days = Math.min(KEEP_DAYS, Math.max(1, Math.floor(Number((e.args ?? '').trim()) || 7)))
    return { text: await spendReport($, days) }
  })

  on('turn.start', async ($, e, next) => {
    // Lượt của subagent cũng phát turn.start; chỉ lượt của luồng chính được đếm.
    if (e.agentId === undefined) {
      await quietly(async () => {
        bank(await beginTurn($))
        await setBusy($, true)
      })
    }
    return next(e)
  })

  on('turn.step', async function* ($, e, next) {
    if (e.agentId !== undefined) {
      const agentId = e.agentId
      const result = yield* next(e)
      await quietly(async () => {
        if (result.usage) {
          await agentRequest($, agentId, result.usage.model || e.model, typeof e.effort === 'string' ? e.effort : undefined, result.usage)
          await countRequest($, result.usage)
        }
        bank(await syncUsage($))
      })
      return result
    }

    // Lặp tay: usage nằm ở giá trị trả về của generator, mà for await bỏ mất giá trị đó.
    // Tốc độ đo từ phần tử đầu tiên tới khi dừng, nên không tính lúc chờ token đầu.
    const it = next(e)[Symbol.asyncIterator]()
    let firstAt: number | null = null
    let item = await it.next()
    while (!item.done) {
      const chunk = item.value
      if (firstAt === null) firstAt = await $.clock.now()
      if (chunk.kind === 'stop' && chunk.usage !== null) {
        const tokens = chunk.usage.output_tokens
        const from = firstAt
        await quietly(async () => noteSpeed($, tokens, ((await $.clock.now()) - from) / 1000))
      }
      yield chunk
      item = await it.next()
    }
    const result = item.value
    await quietly(async () => {
      if (result?.usage) await countRequest($, result.usage)
      bank(await syncUsage($))
      await checkAlerts($)
    })
    return result
  })

  on('turn.complete', async ($, e, next) => {
    const agentId = e.agentId
    if (agentId !== undefined) await quietly(() => agentEnded($, agentId, e.reason === 'answer', e.usage ?? null))
    const result = await next(e)
    await quietly(async () => {
      bank(await syncUsage($))
      if (agentId === undefined) {
        await setBusy($, false)
        await checkAlerts($)
        await saveSpend($)
      }
    })
    return result
  })

  on('session.measure', async ($, e, next) => {
    await quietly(async () => {
      bank(await syncUsage($))
      await checkAlerts($)
    })
    return next(e)
  })

  on('agent.spawn', async ($, e, next) => {
    const started = await next(e)
    if (started.deny !== undefined) return started
    await quietly(async () => {
      await agentStarted($, { agentId: started.agentId, toolUseId: e.tool_use_id, type: e.subagentType, description: e.description, model: started.model })
      await autoOpenPanel($)
    })
    return started
  })

  on('ui.render', { component: 'AbovePrompt' }, ($, e, next) => drawBand($, e, next))
  on('ui.render', { component: 'Pane', requestId: PANE_ID }, ($, e) => drawPanel($, e))
  on('ui.render', { component: 'ToolUse' }, ($, e, next) => drawAgentRow($, e, next))
  on('ui.render', { component: 'StatusLine' }, ($, e, next) => drawStatusLine($, e, next))
}
