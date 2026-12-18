// Khung Agents, dòng dưới hàng Agent (F), phần chi phí của subagent (G).
import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

const PLUGIN = 'session-meter'
const PANE = 'session-meter-agents'
const T0 = Date.parse('2026-11-28T02:00:00Z')
const USE = { model: 'claude-opus-5-5', input_tokens: 1000, output_tokens: 2000, cache_read_input_tokens: 10_000, cache_creation_input_tokens: 0 }

async function boot($: Engine, on: On, isOpenRefused = false) {
  const clock = mock.clock(on, { now: T0 })
  const opened: string[] = []
  const panes: string[] = []
  on('ui.open', (_, e) => {
    if (isOpenRefused) return { deny: 'pane held by another plugin' } as never
    const id = (e as { id: string }).id
    opened.push(id)
    if (!panes.includes(id)) panes.push(id)
    return { value: { isPlaced: true } } as never
  })
  on('ui.close', (_, e) => {
    const id = (e as { id: string }).id
    panes.splice(panes.indexOf(id), 1)
    return { value: undefined } as never
  })
  on('ui.panes', () => ({ value: panes.map(id => ({ id })) }) as never)
  on('session.usage', () => ({ value: { startedAt: T0, context: { percent: 3 }, rateLimits: [], cost: { usd: 0 } } }) as never)
  on('agent.spawn', (_, e) => ({ model: 'claude-opus-5-5', agentId: 'a-' + (e as { tool_use_id: string }).tool_use_id }) as never)
  on('turn.start', () => ({ turnId: 't' }) as never)
  on('turn.complete', () => ({ text: '' }) as never)
  on('turn.step', async function* () {
    return { turnId: 't', index: 0, answer: '', toolUses: [], stopReason: 'end_turn', usage: USE } as never
  })
  // Hàng gốc của engine, chỉ cho hàng công cụ; thanh và khung của engine thì để trống.
  on('ui.render', ($, e) => {
    const { Box, Text } = $.ui.resolve(e)
    return e.component === 'ToolUse' ? <Text>engine row</Text> : <Box />
  })
  return { clock, opened, panes }
}

const spawn = (e: Engine, id: string, description = 'Read the docs') =>
  e.agent.spawn({ tool_use_id: id, prompt: 'p', description, subagentType: 'Explore', provider: 'engine', parentModel: 'claude-opus-5-5' } as never)
const step = async ($: Engine, agentId?: string) => {
  const s = ($.turn.step as (e: unknown) => AsyncIterable<unknown>)({ turnId: 't', index: 0, model: 'claude-opus-5-5', messageCount: 1, effort: 'high', ...(agentId ? { agentId } : {}) })
  for await (const _ of s) void _
}
const end = ($: Engine, agentId: string, reason = 'answer') =>
  ($.turn.complete as (e: unknown) => Promise<unknown>)({ reason, answer: '', turnId: 't', isAborted: false, agentId })
const run = async ($: Engine, command: string, args = '') => ((await $.command.run({ command, args } as never)) as { text: string }).text

const paneTexts = async ($: Engine, surface: 'terminal' | 'desktop' = 'terminal', columns = 60) => {
  const ui = await $.ui.mount({ plugin: PLUGIN, surface, component: 'Pane', requestId: PANE, props: { title: 'Agents', isFocused: false, bodyColumns: columns, placement: 'dock', scroll: { offset: 0, bodyRows: 30 }, view: {} } } as never)
  const tree = await ui.drawn()
  const texts: string[] = []
  const walk = (n: unknown): void => {
    if (!n || typeof n !== 'object') return
    const node = n as { type?: string; props?: { label?: string }; children?: unknown[] }
    if (node.type === 'Text') texts.push((node.children ?? []).filter(c => typeof c === 'string').join(''))
    if (node.type === 'Button' && node.props?.label) texts.push('[' + node.props.label + ']')
    for (const c of node.children ?? []) walk(c)
  }
  walk(tree)
  await ui.unmount()
  return { texts, json: JSON.stringify(tree) }
}

test('an empty panel says there are no subagents yet', async ($, on) => {
  await boot($, on)
  expect((await paneTexts($)).texts).toContain('No subagents in this session yet.')
})

test('the panel opens once by itself, lists running then finished agents with model and cost', async ($, on) => {
  const { clock, opened } = await boot($, on)
  await spawn($, 't1')
  await spawn($, 't2', 'Write tests')
  expect(opened.length).toBe(1)
  await clock.advance(90_000)
  await step($, 'a-t1')
  await end($, 'a-t1')
  const { texts } = await paneTexts($)
  expect(texts).toContain('Running · 1')
  expect(texts).toContain('Write tests')
  expect(texts.some(t => t.includes('Finished · 1'))).toBe(true)
  expect(texts).toContain('Explore · Opus 5.5 · high')
  expect(texts.some(t => /ctx 1% · 13k · ≈\$0\.05 · 1:30/.test(t))).toBe(true)
})

test('a refused auto-open still tracks the subagent and leaves no unhandled rejection behind', async ($, on) => {
  const { clock } = await boot($, on, true)
  await spawn($, 't1')
  await clock.advance(50)
  expect((await paneTexts($)).texts).toContain('Running · 1')
})

test('a repeated task is numbered, a failed one is marked', async ($, on) => {
  await boot($, on)
  await spawn($, 't1')
  await end($, 'a-t1', 'error')
  await spawn($, 't2')
  const { texts } = await paneTexts($)
  expect(texts.some(t => t.endsWith('run 2'))).toBe(true)
  expect(texts).toContain('✗')
})

test('panel: manual does not open by itself; /hud panel toggles it', { options: { panel: 'manual' } }, async ($, on) => {
  const { opened, panes } = await boot($, on)
  await spawn($, 't1')
  expect(opened.length).toBe(0)
  expect(await run($, 'hud', 'panel')).toContain('opened')
  expect(panes).toContain(PANE)
  expect(await run($, 'hud', 'panel')).toContain('closed')
  expect(panes).not.toContain(PANE)
})

test('panel: off refuses /hud panel', { options: { panel: 'off' } }, async ($, on) => {
  const { opened } = await boot($, on)
  await spawn($, 't1')
  expect(await run($, 'hud', 'open')).toContain('panel: off')
  expect(opened.length).toBe(0)
})

test('the desktop panel draws the level meter as SVG, the terminal as block characters', async ($, on) => {
  await boot($, on)
  await spawn($, 't1')
  await step($, 'a-t1')
  expect((await paneTexts($, 'desktop')).json).toContain('Svg')
  const term = await paneTexts($, 'terminal')
  expect(term.json).not.toContain('"Svg"')
  expect(term.texts.some(t => /^[▁▂▃▄▅▆▇ ]{3}$/.test(t))).toBe(true)
})

test('compact view keeps one glyph per agent', async ($, on) => {
  await boot($, on)
  await spawn($, 't1')
  await spawn($, 't2')
  await end($, 'a-t2')
  const ui = await $.ui.mount({ plugin: PLUGIN, surface: 'terminal', component: 'Pane', requestId: PANE, props: { title: 'Agents', isFocused: false, bodyColumns: 40, placement: 'dock', scroll: { offset: 0, bodyRows: 30 }, view: {} } } as never)
  await ui.press({ key: 'compact' })
  await ui.unmount()
  const { texts } = await paneTexts($)
  expect(texts.filter(t => t === '● ' || t === '✓ ').length).toBe(2)
})

test('F: the Agent row keeps the engine row and adds model, tokens, cost and time', async ($, on) => {
  const { clock } = await boot($, on)
  await spawn($, 't1')
  const before = await $.ui.mount({ plugin: PLUGIN, surface: 'terminal', component: 'ToolUse', requestId: 't1', props: { tool_use_id: 't1', tool: 'Agent', input: {}, isRunning: true, isErrored: false, isInterrupted: false } } as never)
  expect(await before.find({ type: 'Text', text: /tok/ })).toBeUndefined()
  await before.unmount()
  await clock.advance(90_000)
  await step($, 'a-t1')
  const ui = await $.ui.mount({ plugin: PLUGIN, surface: 'terminal', component: 'ToolUse', requestId: 't1', props: { tool_use_id: 't1', tool: 'Agent', input: {}, isRunning: true, isErrored: false, isInterrupted: false } } as never)
  expect(await ui.find({ type: 'Text', text: /^engine row$/ })).toBeDefined()
  expect((await ui.find({ type: 'Text', text: /tok/ }))?.text).toMatch(/Opus 5\.5 · high · 13k tok · ≈\$0\.05 · 1:30/)
  await ui.unmount()
})

test('F: rowCost off and other tools keep the engine row alone', { options: { rowCost: 'off' } }, async ($, on) => {
  await boot($, on)
  await spawn($, 't1')
  await step($, 'a-t1')
  const ui = await $.ui.mount({ plugin: PLUGIN, surface: 'terminal', component: 'ToolUse', requestId: 't1', props: { tool_use_id: 't1', tool: 'Agent', input: {}, isRunning: false, isErrored: false, isInterrupted: false } } as never)
  expect(await ui.find({ type: 'Text', text: /tok/ })).toBeUndefined()
  await ui.unmount()
})

test('G: the band shows the share of estimated cost spent by subagents', async ($, on) => {
  await boot($, on)
  await ($.turn.start as (e: unknown) => Promise<unknown>)({ text: 'x', turnId: 't' })
  await step($)
  await spawn($, 't1')
  await step($, 'a-t1')
  await step($, 'a-t1')
  await step($, 'a-t1')
  const ui = await $.ui.mount({ plugin: PLUGIN, surface: 'terminal', component: 'AbovePrompt', props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 4, bodyColumns: 160, scroll: { offset: 0, bodyRows: 4 }, view: {} } })
  expect(await ui.find({ type: 'Text', text: /^agents$/ })).toBeDefined()
  expect((await ui.find({ type: 'Text', text: /^\d+%$/ }))?.text).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^75%$/ })).toBeDefined()
  await ui.unmount()
})

test('Hebrew lays the panel out right to left', { options: { language: 'he' } }, async ($, on) => {
  await boot($, on)
  await spawn($, 't1')
  const { texts, json } = await paneTexts($)
  expect(texts).toContain('פועלים · 1')
  expect(json).toContain('row-reverse')
})

test('agentShare off hides the subagent share', { options: { agentShare: 'off' } }, async ($, on) => {
  await boot($, on)
  await ($.turn.start as (e: unknown) => Promise<unknown>)({ text: 'x', turnId: 't' })
  await step($)
  await spawn($, 't1')
  await step($, 'a-t1')
  const ui = await $.ui.mount({ plugin: PLUGIN, surface: 'terminal', component: 'AbovePrompt', props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 4, bodyColumns: 160, scroll: { offset: 0, bodyRows: 4 }, view: {} } })
  expect(await ui.find({ type: 'Text', text: /^agents$/ })).toBeUndefined()
  await ui.unmount()
})
