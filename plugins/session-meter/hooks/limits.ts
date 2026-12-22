// A: hạn mức gói. Đọc số của engine, đối chiếu số mới nhất các phiên khác để lại trong
// $.store, rồi tính dự báo lúc đầy.
//
// Vì sao cần store: engine chỉ đổi số hạn mức khi chính phiên này nhận phản hồi API, nên phiên
// đang nghỉ giữ số cũ trong lúc phiên khác vẫn tiêu. Phần trăm cũng có thể tụt giữa cửa sổ khi
// Anthropic đặt lại hạn mức mà giữ giờ reset. Vì vậy store giữ SỐ ĐỌC MỚI NHẤT (kèm lúc đọc),
// không giữ số lớn nhất. Quy tắc cho mỗi cửa sổ (khoá lim:<kind>):
//   1. Số engine của phiên này vừa đổi: đó là số máy chủ vừa trả. Hiện nó và ghi vào store.
//   2. Số engine không đổi: hiện số của store nếu store được ghi sau lần đổi gần nhất của phiên
//      này; không ghi đè store (phiên nghỉ không được đè số mới của phiên khác).
//   3. Lần đầu phiên thấy cửa sổ: số engine thắng và được ghi khi nó cao hơn store, khi store
//      được ghi trước lúc phiên mở, hoặc store không có lúc đọc. Ngược lại hiện số của store.
// Cửa sổ mới có giờ reset khác nên số của cửa sổ cũ tự bị bỏ.
// Câu trả lời của engine về muộn (isLate) không được ghi gì: theo quy tắc 1 nó trông như một lần
// đổi số thật, nên số cũ sẽ đè số mới trong store của mọi phiên.
import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import type { Window } from '../types'

const windows = atom({ plugin: 'session-meter', key: 'windows' } as const, [] as Window[])

export type EngineLimit = { kind: string; percentUsed: number; resetsAt?: string }
type Stored = { resetsAt: string; percentUsed: number; at?: number }

/**
 * Số engine báo lần trước, kèm lúc nó đổi (0: không rõ). Ở biến module chứ không ở $.state: /clear xoá $.state mà
 * engine vẫn giữ số hạn mức cũ, nên mất mốc này thì số cũ trông như lần đầu thấy (quy tắc 3) và đè
 * số mới của phiên khác.
 */
let readings: Record<string, Required<Stored>> = {}

/** Phải quan sát ít nhất chừng này mới dự báo; dự báo làm tròn tới bước này. */
const MIN_SAMPLE_MS = 600_000
const ROUND_MS = 600_000
/** Cửa sổ dài tính tốc độ trung bình từ lúc mở, để một đợt làm dồn không bị nhân lên cả tuần. */
const WINDOW_LENGTH: Record<string, number> = { seven_day: 7 * 86_400_000 }

/** Mốc đầu mod thấy trong mỗi cửa sổ, cho tốc độ ngắn hạn. Mất khi nạp lại mod: chỉ đo lại. */
const baseline = new Map<string, { resetsAt: number | null; percent: number; at: number }>()

/** Đối chiếu số của engine với store theo ba quy tắc ở đầu tệp; null khi có câu trả lời mới hơn. */
async function reconcile($: EngineInterface, raw: readonly EngineLimit[], sessionStart: number, isLate: () => boolean): Promise<EngineLimit[] | null> {
  const now = await $.clock.now()
  const prev = readings
  const next = { ...prev }
  const out: EngineLimit[] = []

  for (const lim of raw) {
    if (!lim.resetsAt) {
      out.push(lim)
      continue
    }
    const key = 'lim:' + lim.kind
    const got = (await $.store.get(key).catch(() => undefined)) as Stored | undefined
    if (isLate()) return null
    const stored = got && got.resetsAt === lim.resetsAt ? got : undefined
    const mine = prev[lim.kind]
    const moved = mine !== undefined && (mine.resetsAt !== lim.resetsAt || mine.percentUsed !== lim.percentUsed)

    let shown = lim.percentUsed
    let changedAt = mine?.at ?? 0
    let shouldWrite = false

    if (moved || !stored) {
      shouldWrite = true
    } else if (mine === undefined) {
      const engineWins = lim.percentUsed > stored.percentUsed || stored.at === undefined || stored.at < sessionStart
      if (engineWins) shouldWrite = true
      else shown = stored.percentUsed
    } else if ((stored.at ?? 0) > changedAt) {
      shown = stored.percentUsed
    }

    if (shouldWrite) {
      changedAt = now
      const same = stored && stored.percentUsed === lim.percentUsed && stored.at !== undefined && !moved
      if (!same) await $.store.set(key, { resetsAt: lim.resetsAt, percentUsed: lim.percentUsed, at: now }).catch(() => undefined)
    }
    next[lim.kind] = { resetsAt: lim.resetsAt, percentUsed: lim.percentUsed, at: changedAt }
    out.push({ ...lim, percentUsed: shown })
  }

  if (isLate()) return null
  readings = next
  return out
}

/** Thời gian tới lúc đầy, hoặc null khi chưa đủ mẫu, không tăng, hay cửa sổ reset trước. */
const forecast = (lim: EngineLimit, resetsAt: number | null, now: number): number | null => {
  const base = baseline.get(lim.kind)!
  const length = WINDOW_LENGTH[lim.kind]
  const openedAt = length !== undefined && resetsAt !== null ? resetsAt - length : null
  const useAverage = openedAt !== null && openedAt <= now
  const elapsed = useAverage ? now - openedAt : now - base.at
  const rise = useAverage ? lim.percentUsed : lim.percentUsed - base.percent
  if (elapsed < MIN_SAMPLE_MS || rise <= 0 || lim.percentUsed >= 100) return null
  const toFull = ((100 - lim.percentUsed) * elapsed) / rise
  if (resetsAt !== null && toFull >= resetsAt - now) return null
  return Math.max(ROUND_MS, Math.round(toFull / ROUND_MS) * ROUND_MS)
}

/** Dữ liệu cửa sổ cho thanh. */
const toWindows = (raw: readonly EngineLimit[], now: number): Window[] =>
  raw.map(lim => {
    const t = lim.resetsAt ? Date.parse(lim.resetsAt) : NaN
    const resetsAt = Number.isFinite(t) ? t : null
    const b = baseline.get(lim.kind)
    if (!b || b.resetsAt !== resetsAt || lim.percentUsed < b.percent) baseline.set(lim.kind, { resetsAt, percent: lim.percentUsed, at: now })
    return { kind: lim.kind, percent: Math.round(lim.percentUsed), resetsAt, etaMs: forecast(lim, resetsAt, now) }
  })

const sameWindows = (a: readonly Window[], b: readonly Window[]): boolean =>
  a.length === b.length && a.every((w, i) => {
    const o = b[i]!
    return w.kind === o.kind && w.percent === o.percent && w.etaMs === o.etaMs && w.resetsAt === o.resetsAt
  })

/** Đọc, đối chiếu, tính dự báo và ghi state khi có gì đổi. */
export async function refreshWindows($: EngineInterface, raw: readonly EngineLimit[], sessionStart: number, isLate: () => boolean): Promise<void> {
  const current = await reconcile($, raw, sessionStart, isLate)
  if (current === null) return
  const fresh = toWindows(current, await $.clock.now())
  if (!sameWindows(fresh, await read($, windows)) && !isLate()) await update($, windows, () => fresh)
}

/** Nhãn ngắn trên thanh. */
export const windowLabel = (kind: string): string => ({ five_hour: '5h', seven_day: '7d', spend_limit: '$' } as Record<string, string>)[kind] ?? kind
