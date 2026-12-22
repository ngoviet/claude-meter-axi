// Đếm ngược hạn cache prompt của luồng chính, và nhắc trước khi hết. Hạn và tuổi thọ (5 phút hay 1
// giờ) lấy của engine: nó tính từ lúc request BẮT ĐẦU, và thấy cả request giữa hai lượt.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, SessionPromptCache } from 'claude-code'

import { mmss } from './fmt'
import { COUNTDOWN0 } from './initial'
import { notifyOs, projectName } from './notify'
import { OPT, useTtl } from './opts'
import { words } from './text'

const countdown = atom({ plugin: 'session-meter', key: 'countdown' } as const, COUNTDOWN0)
const busy = atom({ plugin: 'session-meter', key: 'busy' } as const, false)
const notified = atom({ plugin: 'session-meter', key: 'notified' } as const, 0)

/**
 * Số giây đem ghi vào state. Chế độ phút làm tròn lên phút cho tới vùng đỏ, nên thanh chỉ
 * vẽ lại mỗi phút thay vì mỗi giây.
 */
export const visibleLeft = (left: number): number => (OPT.isSecondly || left <= OPT.redS ? left : Math.ceil(left / 60) * 60)

export const countdownText = (left: number): string =>
  left <= 0 ? words().expired : OPT.isSecondly || left <= OPT.redS ? mmss(left) : Math.ceil(left / 60) + 'm'

export const countdownLevel = (left: number): 'red' | 'amber' | null => (left <= OPT.redS ? 'red' : left <= OPT.amberS ? 'amber' : null)

/** Hạn engine báo lần trước. Khác đi là có request mới; giữ nguyên thì không đè hạn giả của /hud demo. */
let lease: number | null = null

/** Theo hạn cache của engine; không có mục cache nào thì không đếm. */
export async function followCache($: EngineInterface, cache: SessionPromptCache | undefined): Promise<void> {
  if (cache) useTtl(cache.ttl)
  const expiresAt = cache?.expiresAt ?? null
  if (expiresAt === lease) return
  lease = expiresAt
  const left = expiresAt === null ? null : visibleLeft(Math.max(0, Math.floor((expiresAt - (await $.clock.now())) / 1000)))
  await update($, countdown, () => ({ expiresAt, left }))
  await update($, notified, () => 0)
}

/** Đặt hạn giả (lệnh /hud demo). */
export async function fakeExpiry($: EngineInterface, seconds: number): Promise<void> {
  const now = await $.clock.now()
  await update($, countdown, () => ({ expiresAt: now + seconds * 1000, left: visibleLeft(seconds) }))
  await update($, notified, () => 0)
}

export async function isBusy($: EngineInterface): Promise<boolean> {
  return read($, busy)
}

export async function setBusy($: EngineInterface, value: boolean): Promise<void> {
  if ((await read($, busy)) !== value) await update($, busy, () => value)
}

/** Mỗi giây: số giây còn lại, và nhắc một lần ở mỗi mốc phút khi không có lượt đang chạy. */
export async function tickCache($: EngineInterface): Promise<void> {
  const c = await read($, countdown)
  // left 0: đã hiện "hết hạn", không còn gì để đếm hay nhắc cho tới request sau.
  if (c.expiresAt === null || c.left === 0) return
  const left = Math.max(0, Math.floor((c.expiresAt - (await $.clock.now())) / 1000))
  const shown = visibleLeft(left)
  // Hạn có thể vừa được dời trong lúc tính: số giây này là của hạn cũ, bỏ.
  if (shown !== c.left) await update($, countdown, p => (p.expiresAt === c.expiresAt ? { ...p, left: shown } : p))

  const due = OPT.remindAt.filter(m => left > 0 && left <= m * 60)
  if (due.length === 0) return
  const mark = Math.min(...due)
  const last = await read($, notified)
  if ((last !== 0 && last <= mark) || (await read($, busy))) return
  await update($, notified, () => mark)
  const text = words().cacheIn(Math.ceil(left / 60))
  if (!(await notifyOs($, text, 'session-meter-cache'))) $.ui.toast('⏳ ' + (await projectName($)) + ': ' + text, { timeoutMs: 30_000 })
}
