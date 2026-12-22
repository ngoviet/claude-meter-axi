// Hành vi của thanh, cache, hạn mức (A), /token (B), /spend (C), cảnh báo (D), thông báo (E), /hud.
import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

const PLUGIN = 'session-meter'
const T0 = Date.parse('2026-11-28T02:00:00Z')
const MIN = 60_000
const HOUR = 3_600_000
const BAND = { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 4, bodyColumns: 160, scroll: { offset: 0, bodyRows: 4 }, view: {} }

type Use = { model: string; input_tokens: number; output_tokens: number; cache_read_input_tokens: number; cache_creation_input_tokens: number }
type World = {
  usd: number
  /** undefined: engine chưa có số (phiên mới, hoặc vừa /compact). */
  context: number | undefined
  startedAt: number
  limits: { kind: string; percentUsed: number; resetsAt?: string }[]
  usage: Use | null
  /** Số token ra của câu trả lời giả lập theo luồng (null: không phát chunk nào). */
  stream: number | null
  notifyChannel: string
  toasts: string[]
  notes: string[]
  store: Record<string, unknown>
  /** Số phiên khác ghi chen vào khoá day:* ngay sau lần đọc kế tiếp. */
  race: { usd: number; projects: Record<string, number> } | null
  /** Số lần ghi khoá day:* sắp bị hỏng. */
  failSets: number
  /** Giữ lại đúng một lần đọc sổ của engine (số đã chụp lúc hỏi). */
  holdUsage: (() => Promise<void>) | null
  cwd: string
  root: string
  /** Trả lời vcs.detect theo đường dẫn được hỏi: bản làm việc chứa nó, hay null. */
  detect: (path: string) => Copy | null
  /** Số luồng turn.step ở dưới đã được đóng (chạy hết hoặc bị ngắt giữa chừng). */
  streamsClosed: number
  /** Tuổi thọ cache engine báo; null: engine không báo cache nào. */
  ttl: '5m' | '1h' | null
  /** Hạn cache, dời mỗi khi một request của luồng chính bắt đầu (như engine thật). */
  expiresAt: number | null
  /** Đặt vào thì $.state sống trong Map này thay cho engine, để giả /clear bằng cách xoá nó. */
  state: Map<string, { value: unknown; version: number }> | null
  /** false: bỏ session.start, như sau /clear, /resume, /branch (engine xoá $.state mà không phát lại). */
  isStarted: boolean
}
type Copy = { root: string; mainRoot?: string | null; remote: string | null }

async function boot($: Engine, on: On, seed: Partial<World> = {}) {
  const clock = mock.clock(on, { now: T0 })
  const w: World = { usd: 0, context: 5, startedAt: T0, limits: [], usage: null, stream: null, notifyChannel: 'client', toasts: [], notes: [], store: {}, race: null, failSets: 0, holdUsage: null, cwd: 'D:\\code\\demo', root: 'D:\\code\\demo', detect: () => null, streamsClosed: 0, ttl: '1h', expiresAt: null, state: null, isStarted: true, ...seed }
  // Lõi là store trong bộ nhớ của engine (mock.store, đăng ký bên dưới), nên phiên bản khoá chạy
  // như thật. w.store giữ giá trị để test đọc và sửa.
  let overtaken: string | null = null
  on('store.get', { key: /./ }, async (_, e, next) => {
    const { key, isVersioned } = e as { key: string; isVersioned?: true }
    const core = isVersioned ? await next(e) : null
    const value = w.store[key]
    if (w.race && key.startsWith('day:')) {
      w.store[key] = w.race
      w.race = null
      overtaken = key
    }
    return { ...(core as object | null), value } as never
  })
  on('store.set', { key: /./ }, async (_, e, next) => {
    const { key, value, ifVersion } = e as { key: string; value: unknown; ifVersion?: number }
    if (w.failSets > 0 && key.startsWith('day:')) {
      w.failSets--
      return { deny: 'disk full' } as never
    }
    // Khoá vừa bị ghi chen: đưa lõi một phiên bản lệch để nó từ chối như khi phiên khác đã ghi.
    if (overtaken === key && ifVersion !== undefined) {
      overtaken = null
      return next({ ...e, ifVersion: ifVersion + 1 } as never)
    }
    const done = await next(e)
    if ((done as { value?: { isSet?: boolean } }).value?.isSet !== false) w.store[key] = value
    return done
  })
  on('store.delete', { key: /./ }, (_, e, next) => {
    delete w.store[(e as { key: string }).key]
    return next(e)
  })
  mock.store(on, w.store)
  if (w.state) {
    const kept = w.state
    on('state.get', (_, e) => ({ value: kept.get((e as { key: string }).key) ?? { value: undefined, version: 0 } }) as never)
    on('state.set', (_, e) => {
      const { key, value, ifVersion } = e as { key: string; value: unknown; ifVersion?: number }
      const version = kept.get(key)?.version ?? 0
      if (ifVersion !== undefined && ifVersion !== version) return { value: { isSet: false, version } } as never
      kept.set(key, { value, version: version + 1 })
      return { value: { isSet: true, version: version + 1 } } as never
    })
  }
  on('session.end', (_, e) => ({ sessionId: (e as { sessionId: string }).sessionId }) as never)
  on('session.start', () => ({ cwd: 'D:\\code\\demo' }) as never)
  on('session.cwd', () => ({ value: w.cwd }) as never)
  on('session.root', () => ({ value: w.root }) as never)
  on('vcs.detect', (_, e) => {
    const copy = w.detect((e as { path: string }).path)
    return (copy && { vcs: 'git', mainRoot: null, revision: null, branch: null, defaultBranch: null, ...copy }) as never
  })
  on('command.register', () => ({ value: undefined }) as never)
  on('fs.exists', () => ({ value: false }) as never)
  on('session.usage', async () => {
    const promptCache = w.ttl === null || w.expiresAt === null ? undefined : { isWarm: true, expiresAt: w.expiresAt, ttl: w.ttl }
    const value = { startedAt: w.startedAt, context: { window: 1_000_000, percent: w.context }, rateLimits: w.limits, cost: { usd: w.usd }, promptCache }
    const hold = w.holdUsage
    w.holdUsage = null
    if (hold) await hold()
    return { value } as never
  })
  on('ui.toast', (_, e) => {
    w.toasts.push((e as { text: string }).text)
    return { value: undefined } as never
  })
  on('ui.notify', (_, e) => {
    w.notes.push((e as { text: string }).text)
    return { value: { isSent: true, channel: w.notifyChannel } } as never
  })
  on('tool.call', () => ({ result: { pushSent: false, localSent: false } }) as never)
  on('turn.start', () => ({ turnId: 't' }) as never)
  on('turn.complete', () => ({ text: '' }) as never)
  on('session.measure', (_, e) => ({ changed: (e as { changed: string[] }).changed }) as never)
  on('turn.step', async function* (_, e) {
    if ((e as { agentId?: string }).agentId === undefined && w.ttl !== null) w.expiresAt = clock.now() + (w.ttl === '5m' ? 5 * MIN : HOUR)
    try {
      if (w.stream !== null) {
        yield { kind: 'text', index: 0, text: 'hi' } as never
        await clock.advance(2000)
        yield { kind: 'stop', stopReason: 'end_turn', usage: { input_tokens: 1, output_tokens: w.stream, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } } as never
      }
      return { turnId: 't', index: 0, answer: '', toolUses: [], stopReason: 'end_turn', usage: w.usage } as never
    } finally {
      w.streamsClosed++
    }
  })
  if (w.isStarted) await $.session.start({ source: 'startup', cwd: 'D:\\code\\demo', surface: 'terminal', isInteractive: true } as never)
  return { clock, w }
}

const start = ($: Engine, agentId?: string) => ($.turn.start as (e: unknown) => Promise<unknown>)({ text: 'x', turnId: 't', ...(agentId ? { agentId } : {}) })
const step = async ($: Engine, agentId?: string) => {
  const s = ($.turn.step as (e: unknown) => AsyncIterable<unknown>)({ turnId: 't', index: 0, model: 'claude-opus-5-5', messageCount: 1, ...(agentId ? { agentId } : {}) })
  for await (const _ of s) void _
}
const finish = ($: Engine, agentId?: string) =>
  ($.turn.complete as (e: unknown) => Promise<unknown>)({ reason: 'answer', answer: 'ok', turnId: 't', isAborted: false, ...(agentId ? { agentId } : {}) })
const turn = async ($: Engine) => {
  await start($)
  await step($)
  await finish($)
}
const run = async ($: Engine, command: string, args = '') => ((await $.command.run({ command, args } as never)) as { text: string }).text

async function bandTexts($: Engine, columns = 160, surface: 'terminal' | 'desktop' = 'terminal') {
  const ui = await $.ui.mount({ plugin: PLUGIN, surface, component: 'AbovePrompt', props: { ...BAND, bodyColumns: columns } })
  const tree = await ui.drawn()
  const drawn = JSON.stringify(tree)
  const texts: string[] = []
  const walk = (n: unknown): void => {
    if (!n || typeof n !== 'object') return
    const node = n as { type?: string; children?: unknown[] }
    if (node.type === 'Text') texts.push((node.children ?? []).filter(c => typeof c === 'string').join(''))
    for (const c of node.children ?? []) walk(c)
  }
  walk(tree)
  await ui.unmount()
  return { texts, drawn }
}
const has = async ($: Engine, re: RegExp, columns = 160) => {
  const ui = await $.ui.mount({ plugin: PLUGIN, surface: 'terminal', component: 'AbovePrompt', props: { ...BAND, bodyColumns: columns } })
  const found = await ui.find({ type: 'Text', text: re })
  await ui.unmount()
  return found !== undefined
}

// --- thanh

test('no band before the first turn, then turn, cost and cache', async ($, on) => {
  const { w } = await boot($, on)
  expect(await has($, /\$/)).toBe(false)
  await start($)
  w.usd = 0.42
  await step($)
  await finish($)
  expect(await has($, /^1$/)).toBe(true)
  expect(await has($, /^\$0\.42$/)).toBe(true)
  expect(await has($, /^60m$/)).toBe(true)
})

test('a subagent turn does not count as a turn or reset the turn cost', async ($, on) => {
  const { w } = await boot($, on)
  await start($)
  w.usd = 1
  await step($)
  await start($, 'a1')
  await step($, 'a1')
  await finish($, 'a1')
  await finish($)
  expect(await has($, /^1$/)).toBe(true)
  expect(await has($, /^\$1\.00$/)).toBe(true)
})

test('the cache expires one TTL after the last request started, not after the answer ended', async ($, on) => {
  const { clock } = await boot($, on)
  await start($)
  await step($)
  await clock.advance(4 * MIN)
  await finish($)
  expect(await has($, /^56m$/)).toBe(true)
})

test('minutes mode turns to mm:ss in the last 10 minutes; a cancelled turn keeps the old expiry', async ($, on) => {
  const { clock } = await boot($, on)
  await turn($)
  await clock.advance(51 * MIN)
  expect(await has($, /^09:00$/)).toBe(true)
  await start($)
  await finish($)
  expect(await has($, /^09:00$/)).toBe(true)
})

test('a narrow band drops the least important pieces instead of wrapping', async ($, on) => {
  const { w } = await boot($, on, { limits: [] })
  await start($)
  w.usd = 3.5
  await step($)
  await finish($)
  const wide = await bandTexts($, 160)
  expect(wide.texts).toContain('turn')
  const narrow = await bandTexts($, 36)
  expect(narrow.texts).not.toContain('turn')
  expect(narrow.texts.some(t => t.startsWith('$3.50'))).toBe(true)
  expect(narrow.texts.some(t => /m$/.test(t))).toBe(true)
})

test('the terminal never gets Svg; the desktop gets icons', async ($, on) => {
  await boot($, on)
  await turn($)
  expect((await bandTexts($, 160, 'terminal')).drawn).not.toContain('"Svg"')
  expect((await bandTexts($, 160, 'desktop')).drawn).toContain('Svg')
})

// --- E: nhắc cache

test('the cache reminder fires once per mark, skips a bell-only channel and falls back to a toast', async ($, on) => {
  const { clock, w } = await boot($, on, { notifyChannel: 'terminal_bell' })
  await turn($)
  await clock.advance(50 * MIN + 1000)
  expect(w.notes.length).toBe(1)
  expect(w.toasts.filter(t => t.includes('10')).length).toBe(1)
  await clock.advance(5000)
  expect(w.notes.length).toBe(1)
  await clock.advance(5 * MIN)
  expect(w.notes.length).toBe(2)
})

test('/hud demo previews the reminder', async ($, on) => {
  const { clock, w } = await boot($, on)
  await turn($)
  expect(await run($, 'hud', 'demo 6')).toContain('6')
  await clock.advance(61_000)
  expect(w.notes.some(n => n.includes('5'))).toBe(true)
})

// --- A: hạn mức

test('A: 5-hour limit, then a fill forecast when the pace beats the reset', async ($, on) => {
  const { clock, w } = await boot($, on)
  const resetsAt = new Date(T0 + 3 * HOUR).toISOString()
  w.limits = [{ kind: 'five_hour', percentUsed: 42, resetsAt }]
  await turn($)
  expect(await has($, /^42%$/)).toBe(true)
  expect(await has($, /^⚠/)).toBe(false)
  await clock.advance(30 * MIN)
  w.limits = [{ kind: 'five_hour', percentUsed: 52, resetsAt }]
  await turn($)
  expect(await has($, /^⚠2h20$/)).toBe(true)
})

test('A: no forecast when the window resets first', async ($, on) => {
  const { clock, w } = await boot($, on)
  const resetsAt = new Date(T0 + HOUR).toISOString()
  w.limits = [{ kind: 'five_hour', percentUsed: 10, resetsAt }]
  await turn($)
  await clock.advance(20 * MIN)
  w.limits = [{ kind: 'five_hour', percentUsed: 12, resetsAt }]
  await turn($)
  expect(await has($, /^⚠/)).toBe(false)
})

test('A: the weekly window uses the average since it opened, so a burst raises no alarm', async ($, on) => {
  const { clock, w } = await boot($, on)
  const resetsAt = new Date(T0 + 4 * 24 * HOUR).toISOString()
  w.limits = [{ kind: 'seven_day', percentUsed: 16, resetsAt }]
  await turn($)
  await clock.advance(30 * MIN)
  w.limits = [{ kind: 'seven_day', percentUsed: 26, resetsAt }]
  await turn($)
  expect(await has($, /^26%$/)).toBe(true)
  expect(await has($, /^⚠/)).toBe(false)
})

test('A: an idle session shows the newer reading another session stored', async ($, on) => {
  const resetsAt = new Date(T0 + 4 * HOUR).toISOString()
  const { clock, w } = await boot($, on)
  w.limits = [{ kind: 'five_hour', percentUsed: 40, resetsAt }]
  await turn($)
  await clock.advance(10 * MIN)
  w.store['lim:five_hour'] = { resetsAt, percentUsed: 47, at: T0 + 10 * MIN }
  await turn($)
  expect(await has($, /^47%$/)).toBe(true)
  expect((w.store['lim:five_hour'] as { percentUsed: number }).percentUsed).toBe(47)
})

test('A: a reset inside the window wins when this session sees the drop', async ($, on) => {
  const resetsAt = new Date(T0 + 3 * 24 * HOUR).toISOString()
  const { clock, w } = await boot($, on)
  w.limits = [{ kind: 'seven_day', percentUsed: 100, resetsAt }]
  await turn($)
  await clock.advance(MIN)
  w.limits = [{ kind: 'seven_day', percentUsed: 85, resetsAt }]
  await turn($)
  expect(await has($, /^85%$/)).toBe(true)
  expect((w.store['lim:seven_day'] as { percentUsed: number }).percentUsed).toBe(85)
})

test('A: a new session after a reset trusts its own lower number over an old stored one', async ($, on) => {
  const resetsAt = new Date(T0 + 3 * 24 * HOUR).toISOString()
  const { w } = await boot($, on, { startedAt: T0, store: { 'lim:seven_day': { resetsAt, percentUsed: 100 } } })
  w.limits = [{ kind: 'seven_day', percentUsed: 85, resetsAt }]
  await turn($)
  expect(await has($, /^85%$/)).toBe(true)
})

test('A: a new session keeps a higher reading another session stored after it opened', async ($, on) => {
  const resetsAt = new Date(T0 + 3 * HOUR).toISOString()
  const { w } = await boot($, on, { startedAt: T0 - HOUR, store: { 'lim:five_hour': { resetsAt, percentUsed: 60, at: T0 - MIN } } })
  w.limits = [{ kind: 'five_hour', percentUsed: 55, resetsAt }]
  await turn($)
  expect(await has($, /^60%$/)).toBe(true)
})

// --- D: cảnh báo

test('D: each threshold alerts once; context re-arms after it falls below 50%', async ($, on) => {
  const { w } = await boot($, on)
  w.context = 72
  await turn($)
  await turn($)
  expect(w.toasts.filter(t => t.includes('70') || t.includes('72')).length).toBe(1)
  w.context = 30
  await turn($)
  w.context = 75
  await turn($)
  expect(w.toasts.filter(t => t.includes('75')).length).toBe(1)
})

test('D: a limit alert re-arms when the percent drops below it in the same window', async ($, on) => {
  const { w } = await boot($, on)
  const resetsAt = new Date(T0 + 2 * 24 * HOUR).toISOString()
  w.limits = [{ kind: 'seven_day', percentUsed: 81, resetsAt }]
  await turn($)
  w.limits = [{ kind: 'seven_day', percentUsed: 60, resetsAt }]
  await turn($)
  w.limits = [{ kind: 'seven_day', percentUsed: 82, resetsAt }]
  await turn($)
  expect(w.toasts.filter(t => /8[12]%/.test(t)).length).toBe(2)
})

test('D: budget alerts at 75% and 100%', { options: { budgetUsd: '2' } }, async ($, on) => {
  const { w } = await boot($, on)
  w.usd = 1.6
  await turn($)
  w.usd = 2.1
  await turn($)
  expect(w.toasts.filter(t => t.includes('$2.00')).length).toBe(2)
})

// --- B: /token

test('B: /token counts the main thread and subagents, USD from the session ledger', async ($, on) => {
  const { w } = await boot($, on)
  w.usd = 1
  expect(await run($, 'token', 'start fix bug')).toContain('fix bug')
  w.usage = { model: 'claude-opus-5-5', input_tokens: 100, output_tokens: 200, cache_read_input_tokens: 3000, cache_creation_input_tokens: 400 }
  await start($)
  await step($)
  await step($, 'a1')
  w.usd = 1.75
  await finish($)
  const live = await run($, 'token')
  expect(live).toContain('calls 2')
  expect(live).toContain('cache_read 6,000')
  const done = await run($, 'token', 'stop')
  expect(done).toContain('USD $0.75')
  expect(await run($, 'token')).toContain('/token start')
})

// --- C: /spend

test('C: /spend keeps cost per day and project across sessions', { options: { utcOffset: '7' } }, async ($, on) => {
  const { w } = await boot($, on, { store: { 'day:2026-11-27': { usd: 2, projects: { other: 2 } } } })
  w.usd = 0.5
  await turn($)
  const text = await run($, 'spend', '3')
  expect(text).toContain('2026-11-27')
  expect(text).toContain('2026-11-28')
  expect(text).toContain('$2.50')
  expect(text).toContain('demo $0.50')
})

test('C: /spend with nothing stored says so', async ($, on) => {
  await boot($, on)
  expect(await run($, 'spend')).toBe('No cost recorded yet.')
})

// --- /hud và ngôn ngữ

test('/hud hides and shows the band', async ($, on) => {
  await boot($, on)
  await turn($)
  expect(await run($, 'hud')).toContain('hidden')
  expect(await has($, /^1$/)).toBe(false)
  await run($, 'hud', 'band')
  expect(await has($, /^1$/)).toBe(true)
  expect(await run($, 'hud', 'width')).toMatch(/\d+ columns/)
})

test('band: off draws nothing and /hud says why', { options: { band: 'off' } }, async ($, on) => {
  await boot($, on)
  await turn($)
  expect(await has($, /^1$/)).toBe(false)
  expect(await run($, 'hud')).toContain('band: off')
})

test('a fixed language applies before session.start ends, numbers group the Vietnamese way', { options: { language: 'vi' } }, async ($, on) => {
  const { w } = await boot($, on)
  await turn($)
  expect(await has($, /^lượt$/)).toBe(true)
  await run($, 'token', 'start')
  w.usage = { model: 'claude-opus-5-5', input_tokens: 12345, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 }
  await step($)
  expect(await run($, 'token')).toContain('input 12.345')
})

test('Russian and Hebrew strings exist for every command', { options: { language: 'he' } }, async ($, on) => {
  await boot($, on)
  expect(await run($, 'spend')).toBe('עדיין לא נרשמה עלות.')
})

// --- bổ sung: tốc độ, session.measure, mốc chi phí, cộng chồng, tuỳ chọn

test('speed is output tokens over the time from the first chunk to the stop', async ($, on) => {
  const { w } = await boot($, on, { stream: 300 })
  await turn($)
  expect(await has($, /^150 tok\/s$/)).toBe(true)
  w.stream = 5
  await turn($)
  expect(await has($, /^150 tok\/s$/)).toBe(true)
})

test('a step cut off mid-stream closes the stream beneath it', async ($, on) => {
  const { w } = await boot($, on, { stream: 300 })
  await start($)
  const s = ($.turn.step as (e: unknown) => AsyncIterable<unknown>)({ turnId: 't', index: 0, model: 'claude-opus-5-5', messageCount: 1 })
  for await (const _ of s) {
    void _
    break
  }
  expect(w.streamsClosed).toBe(1)
})

test('session.measure refreshes the limits between turns', async ($, on) => {
  const { w } = await boot($, on)
  const resetsAt = new Date(T0 + 3 * HOUR).toISOString()
  w.limits = [{ kind: 'five_hour', percentUsed: 20, resetsAt }]
  await turn($)
  w.limits = [{ kind: 'five_hour', percentUsed: 31, resetsAt }]
  await ($.session.measure as (e: unknown) => Promise<unknown>)({ context: { percent: 5 }, rateLimits: w.limits, cost: { usd: 0 }, changed: ['rateLimits'] })
  expect(await has($, /^31%$/)).toBe(true)
})

test('a resumed session does not book its earlier cost to today', { options: { utcOffset: '7' } }, async ($, on) => {
  const { w } = await boot($, on, { usd: 50 })
  await start($)
  w.usd = 50.5
  await step($)
  await finish($)
  expect(await run($, 'spend', '1')).toContain('Total: $0.50')
})

test('overlapping steps book each dollar once', { options: { utcOffset: '7' } }, async ($, on) => {
  const { w } = await boot($, on)
  await start($)
  w.usd = 1
  await Promise.all([step($, 'a1'), step($, 'a2'), step($, 'a3')])
  await finish($)
  expect(await run($, 'spend', '1')).toContain('Total: $1.00')
})

test('limits off hides the plan limits', { options: { limits: 'off' } }, async ($, on) => {
  const { w } = await boot($, on)
  w.limits = [{ kind: 'five_hour', percentUsed: 42, resetsAt: new Date(T0 + HOUR).toISOString() }]
  await turn($)
  expect(await has($, /^42%$/)).toBe(false)
})

test('alerts off raises nothing', { options: { alerts: 'off' } }, async ($, on) => {
  const { w } = await boot($, on)
  w.context = 90
  await turn($)
  expect(w.toasts.length).toBe(0)
})

test('countdown seconds shows mm:ss for the whole hour', { options: { countdown: 'seconds' } }, async ($, on) => {
  await boot($, on)
  await turn($)
  expect(await has($, /^60:00$/)).toBe(true)
})

// --- sổ chi phí: tên dự án, ghi hỏng, ghi chen, bản đọc cũ

const spent = async ($: Engine, w: World, usd: number) => {
  await start($)
  w.usd = usd
  await step($)
  await finish($)
}

// Đường dẫn kiểu /code/... là tuyệt đối cả trên Linux (CI) lẫn Windows. Bản giả vcs.detect suy
// `root` từ đường dẫn được hỏi, vì engine chỉ nhận root là thư mục đó hoặc cha của nó.
test('C: a shell cd or a worktree does not split a project', { options: { utcOffset: '7' } }, async ($, on) => {
  const tree = '/code/demo/.claude/worktrees/goofy-1'
  const detect = (path: string) => ({ root: path, mainRoot: '/code/demo', remote: 'https://github.com/o/other-name.git' })
  const { w } = await boot($, on, { cwd: tree + '/bin', root: tree, detect })
  await spent($, w, 0.5)
  expect(await run($, 'spend', '1')).toContain('demo $0.50')
})

test('C: a bare pipeline repository is named after its remote', { options: { utcOffset: '7' } }, async ($, on) => {
  // Worktree tạm của kho trần: mainRoot là kho x.git, hoặc null (khi đó chỉ còn mã ULID).
  const tree = '/u/.no-mistakes/worktrees/2186/01ARZ3NDEKTSV4RRFFQ69G5FAV'
  const bareRepo = '/u/.no-mistakes/repos/0a1b2c3d4e5f.git'
  const { w } = await boot($, on, { root: tree, detect: path => ({ root: path, mainRoot: bareRepo, remote: 'https://github.com/o/claude-meter-axi.git' }) })
  await spent($, w, 0.5)
  w.detect = path => ({ root: path, remote: 'git@github.com:o/second-repo.git' })
  await spent($, w, 0.75)
  w.detect = path => ({ root: path, mainRoot: bareRepo, remote: '/code/local-clone/.git' })
  await spent($, w, 0.85)
  const text = await run($, 'spend', '1')
  expect(text).toContain('claude-meter-axi $0.50')
  expect(text).toContain('second-repo $0.25')
  expect(text).toContain('local-clone $0.10')
})

test('C: a shell cd into another repository does not move the spend there', { options: { utcOffset: '7' } }, async ($, on) => {
  // Mỗi kho chứa một thư mục src: gốc kho là đường dẫn được hỏi, bỏ đuôi src.
  const detect = (path: string) => ({ root: path.replace(/[\\/]src$/, ''), remote: null })
  const { w } = await boot($, on, { cwd: '/code/other/src', root: '/code/demo', detect })
  await spent($, w, 0.5)
  expect(await run($, 'spend', '1')).toContain('demo $0.50')
})

test('C: outside a repository the project is the session root, not the shell folder', { options: { utcOffset: '7' } }, async ($, on) => {
  const { w } = await boot($, on, { cwd: 'D:\\code\\plain\\bin', root: 'D:\\code\\plain' })
  await spent($, w, 0.5)
  expect(await run($, 'spend', '1')).toContain('plain $0.50')
})

test('C: a failed write is kept for the next turn, not lost', { options: { utcOffset: '7' } }, async ($, on) => {
  const { w } = await boot($, on, { failSets: 1 })
  await spent($, w, 0.5)
  await spent($, w, 0.8)
  expect(await run($, 'spend', '1')).toContain('Total: $0.80')
})

test('C: a write that races another session keeps both amounts', { options: { utcOffset: '7' } }, async ($, on) => {
  const { w } = await boot($, on)
  w.race = { usd: 5, projects: { other: 5 } }
  await spent($, w, 0.5)
  expect(await run($, 'spend', '1')).toContain('Total: $5.50')
})

test('C: a late ledger reading at turn start is not booked twice', { options: { utcOffset: '7' } }, async ($, on) => {
  const { w } = await boot($, on)
  await spent($, w, 1)
  let release = () => {}
  let reached = () => {}
  const asked = new Promise<void>(r => (reached = r))
  const gate = new Promise<void>(r => (release = r))
  w.holdUsage = () => (reached(), gate)
  const starting = start($)
  await asked
  w.usd = 2
  await step($, 'a1')
  release()
  await starting
  await finish($)
  expect(await run($, 'spend', '1')).toContain('Total: $2.00')
})

test('C: a ledger that restarts from zero is still counted', { options: { utcOffset: '7' } }, async ($, on) => {
  const { w } = await boot($, on)
  await spent($, w, 5)
  w.usd = 0.2
  await spent($, w, 0.5)
  await spent($, w, 0.6)
  expect(await run($, 'spend', '1')).toContain('Total: $5.40')
})

test('D: overlapping measures raise each alert once', async ($, on) => {
  const { w } = await boot($, on)
  w.context = 90
  const measure = () => ($.session.measure as (e: unknown) => Promise<unknown>)({ context: { percent: 90 }, rateLimits: [], cost: { usd: 0 }, changed: ['context'] })
  await Promise.all([measure(), measure(), measure()])
  expect(w.toasts.length).toBe(2)
})

// --- đổi phiên trong tiến trình, tiền phát sinh ngoài lượt, bản đọc muộn, số của engine

const endSession = ($: Engine, reason = 'prompt_input_exit') => ($.session.end as (e: unknown) => Promise<unknown>)({ reason, sessionId: 's', resume: { id: 's' } })
const measure = ($: Engine) => ($.session.measure as (e: unknown) => Promise<unknown>)({ context: { window: 1_000_000 }, rateLimits: [], cost: { usd: 0 }, changed: ['rateLimits'] })
const dayTotal = (w: World) => (w.store['day:2026-11-28'] as { usd: number } | undefined)?.usd

test('C: /resume inside the process does not book the resumed session again', { options: { utcOffset: '7' } }, async ($, on) => {
  // Engine xoá $.state, tráo sổ sang phiên cũ ($50) và không phát session.start.
  const { w } = await boot($, on, { usd: 50, isStarted: false })
  await spent($, w, 50.5)
  expect(dayTotal(w)).toBe(0.5)
  expect(await has($, /^\$0\.50$/)).toBe(true)
})

test('C: a ledger swapped for another session starts a new count', { options: { utcOffset: '7' } }, async ($, on) => {
  const { w } = await boot($, on)
  await spent($, w, 2)
  w.startedAt = T0 - 24 * HOUR
  w.usd = 80
  await measure($)
  await spent($, w, 80.25)
  expect(dayTotal(w)).toBe(2.25)
})

test('C: cost that lands after the last turn (a /compact) is booked when the session ends', { options: { utcOffset: '7' } }, async ($, on) => {
  const { w } = await boot($, on)
  await spent($, w, 0.5)
  w.usd = 0.7
  await endSession($)
  expect(dayTotal(w)).toBe(0.7)
})

test('C: many small costs add up to the ledger, rounding loses none of them', { options: { utcOffset: '7' } }, async ($, on) => {
  const { w } = await boot($, on)
  for (let i = 1; i <= 10; i++) await spent($, w, i * 0.00004)
  expect(dayTotal(w)).toBe(0.0004)
})

test('C: an idle session books late cost without waiting for a turn', { options: { utcOffset: '7' } }, async ($, on) => {
  const { clock, w } = await boot($, on)
  await spent($, w, 0.5)
  w.usd = 0.7
  await clock.advance(MIN)
  expect(dayTotal(w)).toBe(0.7)
})

test('A: a session left alone picks up what another session stored', async ($, on) => {
  const resetsAt = new Date(T0 + 4 * HOUR).toISOString()
  const { clock, w } = await boot($, on)
  w.limits = [{ kind: 'five_hour', percentUsed: 40, resetsAt }]
  await turn($)
  await clock.advance(MIN)
  w.store['lim:five_hour'] = { resetsAt, percentUsed: 47, at: T0 + MIN }
  await clock.advance(MIN)
  expect(await has($, /^47%$/)).toBe(true)
})

test('A: a late reading does not put an old percent back or into the store', async ($, on) => {
  const resetsAt = new Date(T0 + 4 * HOUR).toISOString()
  const { w } = await boot($, on)
  w.limits = [{ kind: 'five_hour', percentUsed: 40, resetsAt }]
  await turn($)
  const old = holdUsage(w)
  const late = measure($)
  await old.asked
  w.limits = [{ kind: 'five_hour', percentUsed: 45, resetsAt }]
  await measure($)
  old.release()
  await late
  expect(await has($, /^45%$/)).toBe(true)
  expect((w.store['lim:five_hour'] as { percentUsed: number }).percentUsed).toBe(45)
})

/** Giữ từng lần đọc hạn mức trong store: mỗi hold() chặn một lần đọc kế tiếp cho tới khi gọi release. */
const holdLimits = (on: On) => {
  const waiting: { reach: () => void; gate: Promise<void> }[] = []
  on('store.get', { key: 'lim:five_hour' }, async (_, e, next) => {
    const held = waiting.shift()
    held?.reach()
    await held?.gate
    return next(e)
  })
  return () => {
    let reach = () => {}
    let release = () => {}
    const asked = new Promise<void>(r => (reach = r))
    const gate = new Promise<void>(r => (release = r))
    waiting.push({ reach, gate })
    return { asked, release }
  }
}

test('A: a reading overtaken while it looks in the store writes nothing', async ($, on) => {
  const resetsAt = new Date(T0 + 4 * HOUR).toISOString()
  const hold = holdLimits(on)
  const { w } = await boot($, on)
  w.limits = [{ kind: 'five_hour', percentUsed: 40, resetsAt }]
  await turn($)
  w.limits = [{ kind: 'five_hour', percentUsed: 43, resetsAt }]
  const one = hold()
  const first = measure($)
  await one.asked
  w.limits = [{ kind: 'five_hour', percentUsed: 45, resetsAt }]
  await measure($)
  one.release()
  await first
  expect((w.store['lim:five_hour'] as { percentUsed: number }).percentUsed).toBe(45)
  expect(await has($, /^45%$/)).toBe(true)
})

test('C: the last reading of a session counts even when another one overtakes it', { options: { utcOffset: '7' } }, async ($, on) => {
  const resetsAt = new Date(T0 + 4 * HOUR).toISOString()
  const hold = holdLimits(on)
  const { w } = await boot($, on)
  w.limits = [{ kind: 'five_hour', percentUsed: 40, resetsAt }]
  await spent($, w, 0.5)
  w.usd = 0.7
  const one = hold()
  const two = hold()
  const ending = endSession($)
  await one.asked
  const other = measure($)
  await two.asked
  one.release()
  await ending
  // Tiến trình có thể tắt ngay sau đây, nên khoản cuối phải nằm trong store rồi.
  expect(dayTotal(w)).toBe(0.7)
  two.release()
  await other
})

test('A: after /clear the old reading of this process does not replace a newer stored one', async ($, on) => {
  // Engine xoá $.state và đổi startedAt, nhưng giữ nguyên số hạn mức cũ (đo trên 2.1.336 và 2.1.354).
  const resetsAt = new Date(T0 + 4 * HOUR).toISOString()
  const state = new Map()
  const { clock, w } = await boot($, on, { state })
  w.limits = [{ kind: 'five_hour', percentUsed: 40, resetsAt }]
  await turn($)
  await clock.advance(30 * MIN)
  w.store['lim:five_hour'] = { resetsAt, percentUsed: 60, at: clock.now() }
  await clock.advance(MIN)
  await endSession($, 'clear')
  state.clear()
  w.startedAt = clock.now()
  w.usd = 0
  await clock.advance(MIN)
  expect((w.store['lim:five_hour'] as { percentUsed: number }).percentUsed).toBe(60)
  await turn($)
  expect(await has($, /^60%$/)).toBe(true)
})

/** Giữ câu trả lời của lần hỏi sổ kế tiếp; số trong đó chụp ngay lúc hỏi. */
const holdUsage = (w: World) => {
  let reach = () => {}
  let release = () => {}
  const asked = new Promise<void>(r => (reach = r))
  const gate = new Promise<void>(r => (release = r))
  w.holdUsage = () => (reach(), gate)
  return { asked, release }
}

test('C: an answer about the old session that lands after /clear loses no cost of the new one', { options: { utcOffset: '7' } }, async ($, on) => {
  const state = new Map()
  const { clock, w } = await boot($, on, { state })
  await spent($, w, 0.5)
  const old = holdUsage(w)
  const late = measure($)
  await old.asked
  await endSession($, 'clear')
  state.clear()
  await clock.advance(1000)
  w.startedAt = clock.now()
  w.usd = 0
  await start($)
  w.usd = 0.3
  old.release()
  await late
  await step($)
  await finish($)
  expect(dayTotal(w)).toBe(0.8)
})

test('a late answer changes neither the context nor the cache countdown', async ($, on) => {
  const { clock, w } = await boot($, on)
  w.context = 88
  await turn($)
  await clock.advance(10 * MIN)
  const old = holdUsage(w)
  const late = measure($)
  await old.asked
  w.context = 20
  await turn($)
  old.release()
  await late
  expect(await has($, /^20%$/)).toBe(true)
  expect(await has($, /^60m$/)).toBe(true)
})

test('a new request arms the cache reminder again', async ($, on) => {
  const { clock, w } = await boot($, on)
  await turn($)
  await clock.advance(56 * MIN)
  const first = w.notes.length
  expect(first).toBeGreaterThan(0)
  await turn($)
  await clock.advance(56 * MIN)
  expect(w.notes.length).toBe(2 * first)
})

test('context after a /compact reads as unknown, not as the old percent', async ($, on) => {
  // stream: để tốc độ có số, nên dấu – chỉ có thể là của context.
  const { clock, w } = await boot($, on, { stream: 300 })
  w.context = 88
  await turn($)
  expect(await has($, /^88%$/)).toBe(true)
  w.context = undefined
  await clock.advance(MIN)
  expect(await has($, /^88%$/)).toBe(false)
  expect(await has($, /^–$/)).toBe(true)
})

test('the engine says how long the cache lives: 5m counts mm:ss and reminds at one minute', async ($, on) => {
  const { clock, w } = await boot($, on, { ttl: '5m' })
  await turn($)
  expect(await has($, /^05:00$/)).toBe(true)
  // Mốc 5 phút của cache một giờ không áp cho cache 5 phút: lúc còn 3 phút chưa được nhắc.
  await clock.advance(2 * MIN)
  expect(w.notes.length).toBe(0)
  await clock.advance(2 * MIN + 1000)
  expect(w.notes.length).toBe(1)
})

test('no cached prompt means no countdown and no reminder', async ($, on) => {
  const { clock, w } = await boot($, on, { ttl: null })
  await turn($)
  expect(await has($, /^60m$/)).toBe(false)
  await clock.advance(HOUR)
  expect(w.notes.length).toBe(0)
})
