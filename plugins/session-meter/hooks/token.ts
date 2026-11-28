// B: /token đo một tác vụ: 5 số token và USD.
import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import type { Tally } from '../types'
import { duration, money, whole } from './fmt'
import type { Usage } from './price'
import { words } from './text'

const tally = atom({ plugin: 'session-meter', key: 'tally' } as const, null as Tally | null)

/** Cộng một request (luồng chính hay subagent) vào phép đo đang chạy, nếu có. */
export async function countRequest($: EngineInterface, u: Usage): Promise<void> {
  if ((await read($, tally)) === null) return
  await update($, tally, t =>
    t && {
      ...t,
      calls: t.calls + 1,
      input: t.input + (u.input_tokens || 0),
      cacheWrite: t.cacheWrite + (u.cache_creation_input_tokens || 0),
      cacheRead: t.cacheRead + (u.cache_read_input_tokens || 0),
      output: t.output + (u.output_tokens || 0),
    },
  )
}

const report = (t: Tally, at: number, usdNow: number, live: boolean): string => {
  const w = words()
  return [
    w.tallyHead(t.label, duration(at - t.startedAt)) + (live ? ' (' + w.tallyLive + ')' : ''),
    ['calls ' + whole(t.calls), 'input ' + whole(t.input), 'cache_write ' + whole(t.cacheWrite), 'cache_read ' + whole(t.cacheRead), 'output ' + whole(t.output)].join(' · '),
    'USD ' + money(Math.max(0, usdNow - t.usdAtStart)),
    w.tallyNote,
  ].join('\n')
}

/** /token start [nhãn] · /token stop · /token */
export async function tokenCommand($: EngineInterface, args: string): Promise<string> {
  const w = words()
  const [verb = '', ...rest] = args.trim().split(/\s+/)
  const at = await $.clock.now()
  const usdNow = (await $.session.usage()).cost?.usd ?? 0
  const t = await read($, tally)
  if (verb === 'start') {
    if (t) return w.tallyAlready(t.label)
    const label = rest.join(' ').slice(0, 80)
    await update($, tally, () => ({ label, startedAt: at, usdAtStart: usdNow, calls: 0, input: 0, cacheWrite: 0, cacheRead: 0, output: 0 }))
    return w.tallyStarted(label)
  }
  if (!t) return w.tallyNone
  if (verb === 'stop') {
    await update($, tally, () => null)
    return report(t, at, usdNow, false)
  }
  return report(t, at, usdNow, true)
}
