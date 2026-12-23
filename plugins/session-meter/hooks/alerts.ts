// D: cảnh báo theo ngưỡng, mỗi ngưỡng một lần. Ngưỡng cao thêm thông báo hệ thống.
//   context 70/85%: mở lại khi context tụt dưới 50% (sau /compact)
//   hạn mức 80/95% và dự báo đầy: một lần mỗi cửa sổ; mở lại khi phần trăm tụt dưới ngưỡng
//   ngân sách phiên 75/100%
import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import type { Window } from '../types'
import { duration, money } from './fmt'
import { METER0 } from './initial'
import { notifyOs } from './notify'
import { OPT } from './opts'
import { words } from './text'

const fired = atom({ plugin: 'session-meter', key: 'fired' } as const, [] as string[])
const meter = atom({ plugin: 'session-meter', key: 'meter' } as const, METER0)
const windows = atom({ plugin: 'session-meter', key: 'windows' } as const, [] as Window[])

const CONTEXT_MARKS = [70, 85]
export const LIMIT_MARKS = [80, 95]
const BUDGET_MARKS = [75, 100]
const CONTEXT_REARM = 50

async function once($: EngineInterface, key: string, text: string, loud: boolean): Promise<void> {
  if ((await read($, fired)).includes(key)) return
  // Kiểm và đánh dấu trong cùng một update: các hook chạy chồng nhau không cùng báo một ngưỡng.
  let isNew = false
  await update($, fired, list => {
    isNew = !list.includes(key)
    return isNew ? [...list, key].slice(-100) : list
  })
  if (!isNew) return
  $.ui.toast('⚠ ' + text, { timeoutMs: 15_000 })
  if (loud) await notifyOs($, text, 'session-meter-' + key.split(':')[0])
}

async function forget($: EngineInterface, drop: (key: string) => boolean): Promise<void> {
  if ((await read($, fired)).some(drop)) await update($, fired, list => list.filter(k => !drop(k)))
}

export async function checkAlerts($: EngineInterface): Promise<void> {
  if (!OPT.isAlertsOn) return
  const w = words()
  const m = await read($, meter)

  // Chưa có số (vừa /compact) tính như trống: hội thoại đã thu lại.
  const context = m.context ?? 0
  if (context < CONTEXT_REARM) await forget($, k => k.startsWith('ctx:'))
  for (const mark of CONTEXT_MARKS) if (context >= mark) await once($, 'ctx:' + mark, w.contextHit(context), mark === CONTEXT_MARKS[1])

  const at = await $.clock.now()
  const list = await read($, windows)
  // Khoá lim:<kind>:<mốc>:<giờ reset>. Phần trăm tụt dưới mốc trong cùng cửa sổ: mở lại mốc đó.
  await forget($, k => {
    const [tag, kind, mark, reset] = k.split(':')
    if (tag !== 'lim') return false
    const win = list.find(x => x.kind === kind && String(x.resetsAt ?? 'none') === reset)
    return win !== undefined && win.percent < Number(mark)
  })
  for (const win of list) {
    const name = w.limitName[win.kind] ?? win.kind
    const reset = String(win.resetsAt ?? 'none')
    for (const mark of LIMIT_MARKS) {
      if (win.percent >= mark) {
        const left = win.resetsAt === null ? '' : duration(win.resetsAt - at)
        await once($, 'lim:' + win.kind + ':' + mark + ':' + reset, w.limitHit(name, win.percent, left), mark === LIMIT_MARKS[1])
      }
    }
    if (win.etaMs !== null) await once($, 'eta:' + win.kind + ':' + reset, w.limitEta(name, duration(win.etaMs)), false)
  }

  if (OPT.budgetUsd !== null) {
    const pct = Math.floor((m.totalUsd / OPT.budgetUsd) * 100)
    for (const mark of BUDGET_MARKS) if (pct >= mark) await once($, 'bud:' + mark, w.budgetHit(pct, money(m.totalUsd), money(OPT.budgetUsd)), mark === BUDGET_MARKS[1])
  }
}
