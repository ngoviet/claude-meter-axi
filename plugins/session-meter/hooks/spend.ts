// C: /spend, chi phí theo ngày và dự án, giữ trong $.store qua các phiên.
// Khoá day:YYYY-MM-DD → { usd, projects: { <dự án>: usd } }.
import type { EngineInterface } from 'claude-code'

import { money } from './fmt'
import { projectName } from './notify'
import { OPT } from './opts'
import { words } from './text'

type Day = { usd: number; projects: Record<string, number> }

export const KEEP_DAYS = 120

/** Chi phí chưa ghi xuống store; ghi khi lượt chính xong và khi phiên đóng. */
export const unsaved = { usd: 0 }

const localDay = (ms: number): string => {
  const shift = OPT.utcOffsetH === null ? -new Date(ms).getTimezoneOffset() * 60_000 : OPT.utcOffsetH * 3_600_000
  return new Date(ms + shift).toISOString().slice(0, 10)
}

const cents4 = (v: number): number => Math.round(v * 10_000) / 10_000

/** Phiên khác ghi chen giữa đọc và ghi thì đọc lại; quá chừng này lần thì để lượt sau. */
const TRIES = 5

/** Chỉ giữ KEEP_DAYS ngày; gọi khi vừa thêm một ngày mới. */
async function pruneDays($: EngineInterface): Promise<void> {
  const days = (await $.store.keys()).filter(k => k.startsWith('day:')).sort()
  for (const old of days.slice(0, Math.max(0, days.length - KEEP_DAYS))) await $.store.delete(old)
}

/**
 * Cộng phần chưa ghi vào ngày hôm nay. Store dùng chung cho mọi phiên, nên chỉ ghi khi khoá còn
 * đúng phiên bản vừa đọc; ghi không được thì giữ lại số tiền cho lần sau.
 */
export async function saveSpend($: EngineInterface): Promise<void> {
  if (unsaved.usd <= 0) return
  const amount = unsaved.usd
  unsaved.usd = 0
  let isSaved = false
  try {
    const key = 'day:' + localDay(await $.clock.now())
    const project = await projectName($)
    for (let i = 0; i < TRIES && !isSaved; i++) {
      const held = await $.store.get(key, { isVersioned: true })
      // Engine trước 2.1.336 có thể bỏ qua isVersioned và trả thẳng giá trị đã lưu. Ghi tiếp
      // sẽ đè mất tổng của ngày, nên dừng ở đây; số tiền được giữ lại.
      if (typeof held?.version !== 'number') break
      const day = (held.value as Day | undefined) ?? { usd: 0, projects: {} }
      const projects = { ...day.projects, [project]: cents4((day.projects[project] ?? 0) + amount) }
      isSaved = (await $.store.set(key, { usd: cents4(day.usd + amount), projects }, { ifVersion: held.version })).isSet
      if (isSaved && held.value === undefined) await pruneDays($)
    }
  } finally {
    if (!isSaved) unsaved.usd += amount
  }
}

/** Bảng của /spend: mỗi ngày một dòng có cột, rồi tổng và 5 dự án tốn nhất. */
export async function spendReport($: EngineInterface, days: number): Promise<string> {
  const w = words()
  const at = await $.clock.now()
  const rows: { date: string; day: Day }[] = []
  for (let i = days - 1; i >= 0; i--) {
    const date = localDay(at - i * 86_400_000)
    const day = (await $.store.get('day:' + date)) as Day | undefined
    if (day) rows.push({ date, day })
  }
  if (rows.length === 0) return w.spendEmpty
  const peak = Math.max(...rows.map(r => r.day.usd), 0.0001)
  const total = rows.reduce((s, r) => s + r.day.usd, 0)
  const per = new Map<string, number>()
  for (const r of rows) for (const [p, v] of Object.entries(r.day.projects)) per.set(p, (per.get(p) ?? 0) + v)
  const top = [...per.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5)
  const lines = rows.map(r => r.date + '  ' + money(r.day.usd).padStart(9) + '  ' + '▇'.repeat(Math.max(1, Math.round((r.day.usd / peak) * 24))))
  return [w.spendHead(days), ...lines, w.spendTotal + ': ' + money(total), w.spendTop + ': ' + top.map(([p, v]) => p + ' ' + money(v)).join(' · ')].join('\n')
}
