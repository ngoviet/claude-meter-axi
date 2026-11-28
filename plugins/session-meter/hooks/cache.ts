// Đếm ngược hạn cache prompt của luồng chính, và nhắc trước khi hết.
// Tuổi một mục cache tính từ lúc request đọc/ghi nó BẮT ĐẦU, không phải lúc trả lời xong.
import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import { mmss } from './fmt'
import { COUNTDOWN0 } from './initial'
import { notifyOs, projectName } from './notify'
import { OPT } from './opts'
import { words } from './text'

const countdown = atom({ plugin: 'session-meter', key: 'countdown' } as const, COUNTDOWN0)
const busy = atom({ plugin: 'session-meter', key: 'busy' } as const, false)
const notified = atom({ plugin: 'session-meter', key: 'notified' } as const, 0)

/** Lượt chính đang chạy: đã gửi request chưa, và request cuối bắt đầu lúc nào. */
export const mainTurn = { hasRequest: false, lastRequestAt: null as number | null }

/**
 * Số giây đem ghi vào state. Chế độ phút làm tròn lên phút cho tới vùng đỏ, nên thanh chỉ
 * vẽ lại mỗi phút thay vì mỗi giây.
 */
export const visibleLeft = (left: number): number => (OPT.isSecondly || left <= OPT.redS ? left : Math.ceil(left / 60) * 60)

export const countdownText = (left: number): string =>
  left <= 0 ? words().expired : OPT.isSecondly || left <= OPT.redS ? mmss(left) : Math.ceil(left / 60) + 'm'

export const countdownLevel = (left: number): 'red' | 'amber' | null => (left <= OPT.redS ? 'red' : left <= OPT.amberS ? 'amber' : null)

/** Câu trả lời của luồng chính xong: hạn mới tính từ lúc request cuối bắt đầu. */
export async function renewCache($: EngineInterface): Promise<void> {
  const now = await $.clock.now()
  const expiresAt = (mainTurn.lastRequestAt ?? now) + OPT.ttlMs
  const left = Math.max(0, Math.floor((expiresAt - now) / 1000))
  await update($, countdown, () => ({ expiresAt, left: visibleLeft(left) }))
  await update($, notified, () => 0)
}

/** Đặt hạn giả (lệnh /hud demo). */
export async function fakeExpiry($: EngineInterface, seconds: number): Promise<void> {
  const now = await $.clock.now()
  await update($, countdown, () => ({ expiresAt: now + seconds * 1000, left: visibleLeft(seconds) }))
  await update($, notified, () => 0)
}

export async function setBusy($: EngineInterface, value: boolean): Promise<void> {
  if ((await read($, busy)) !== value) await update($, busy, () => value)
}

/** Mỗi giây: số giây còn lại, và nhắc một lần ở mỗi mốc phút khi không có lượt đang chạy. */
export async function tickCache($: EngineInterface): Promise<void> {
  const c = await read($, countdown)
  if (c.expiresAt === null) return
  const left = Math.max(0, Math.floor((c.expiresAt - (await $.clock.now())) / 1000))
  const shown = visibleLeft(left)
  if (shown !== c.left) await update($, countdown, p => ({ ...p, left: shown }))

  const due = OPT.remindAt.filter(m => left > 0 && left <= m * 60)
  if (due.length === 0) return
  const mark = Math.min(...due)
  const last = await read($, notified)
  if ((last !== 0 && last <= mark) || (await read($, busy))) return
  await update($, notified, () => mark)
  const text = words().cacheIn(Math.ceil(left / 60))
  if (!(await notifyOs($, text, 'session-meter-cache'))) $.ui.toast('⏳ ' + (await projectName($)) + ': ' + text, { timeoutMs: 30_000 })
}
