// Khung Agents: mỗi subagent một khối (mô tả, model, context, chi phí, thời gian), đang chạy
// ở trên, đã xong ở dưới. Cùng một cây cho mọi bề mặt; ngoài terminal thêm hình SVG.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, MatchedHook } from 'claude-code'

import type { Agent } from '../types'
import { TONE, barSvg, meterSvg, meterText } from './art'
import { clock, compact, moneyTight } from './fmt'
import { VIEW0 } from './initial'
import { OPT, PANE_ID } from './opts'
import { shortModel } from './price'
import { effortName, isRtl, words } from './text'

const agents = atom({ plugin: 'session-meter', key: 'agents' } as const, [] as Agent[])
const view = atom({ plugin: 'session-meter', key: 'view' } as const, VIEW0)
const now = atom({ plugin: 'session-meter', key: 'now' } as const, 0)

export async function openPanel($: EngineInterface): Promise<void> {
  const at = await $.clock.now()
  await update($, now, () => at)
  await $.ui.open({ id: PANE_ID, title: words().paneTitle })
}

/** Bật/tắt khung; true khi khung đang mở sau lệnh. */
export async function togglePanel($: EngineInterface): Promise<boolean> {
  if ((await $.ui.panes()).some(p => p.id === PANE_ID)) {
    await $.ui.close({ id: PANE_ID })
    return false
  }
  await openPanel($)
  return true
}

/** Subagent đầu tiên của phiên: tự mở khung một lần (panel: auto). */
export async function autoOpenPanel($: EngineInterface): Promise<void> {
  if (OPT.panel !== 'auto' || (await read($, view)).hasAutoOpened) return
  await update($, view, v => ({ ...v, hasAutoOpened: true }))
  // Không chờ: subagent không bị giữ lại vì khung. Nhưng open bị từ chối (khung đang do plugin
  // khác giữ) thì nó reject, và một reject không ai bắt là lỗi chưa xử lý của cả mod.
  void $.ui.open({ id: PANE_ID, title: words().paneTitle }).catch(() => undefined)
}

export const ranFor = (a: Agent, at: number): number => (a.endedAt ?? Math.max(at, a.startedAt)) - a.startedAt
export const ctxPercent = (a: Agent): number => (a.contextMax > 0 ? Math.min(100, Math.round((a.contextTokens / a.contextMax) * 100)) : 0)
export const modelLine = (a: Agent): string => shortModel(a.model) + (a.effort ? ' · ' + effortName(a.effort) : '')

const GLYPH: Record<string, string> = { running: '●', done: '✓', failed: '✗' }
const textBar = (pct: number, width: number): string => {
  const full = Math.round((pct / 100) * width)
  return '━'.repeat(full) + '┄'.repeat(Math.max(0, width - full))
}

type PaneHook = MatchedHook<'ui.render', { component: 'Pane'; requestId: typeof PANE_ID }>

export async function drawPanel($: Parameters<PaneHook>[0], e: Parameters<PaneHook>[1]): Promise<Awaited<ReturnType<PaneHook>>> {
  const w = words()
  const ui = $.ui.resolve(e)
  const { Box, Text, Button } = ui
  const Svg = e.surface !== 'terminal' && 'Svg' in ui ? ui.Svg : null
  const all = await read($, agents)
  const v = await read($, view)
  // Đồng hồ không lùi trước lúc agent mới nhất bắt đầu (mốc now có thể chưa kịp nhích).
  const at = all.reduce((t, a) => (a.startedAt > t ? a.startedAt : t), await read($, now))
  const frame = Math.floor(at / 1000)
  const rtl = isRtl()
  const dir = rtl ? 'row-reverse' : 'row'

  // Mới nhất lên đầu trong mỗi nhóm.
  const newestFirst = [...all].reverse()
  const running: Agent[] = []
  const finished: Agent[] = []
  for (const a of newestFirst) (a.status === 'running' ? running : finished).push(a)
  let usd = 0
  let tokens = 0
  let first = Infinity
  let last = -Infinity
  for (const a of all) {
    usd += a.usd
    tokens += a.tokens
    first = Math.min(first, a.startedAt)
    last = Math.max(last, a.endedAt ?? Math.max(at, a.startedAt))
  }
  const span = all.length > 0 ? last - first : 0
  const summary = '≈' + moneyTight(usd) + ' · ' + compact(tokens) + ' ' + w.tokens + ' · ' + clock(span)
  const barWidth = Math.min(24, Math.max(6, (e.props.bodyColumns || 40) - 36))

  const block = (a: Agent) => {
    const live = a.status === 'running'
    const ctx = ctxPercent(a)
    const tone = a.status === 'failed' ? TONE.red : a.status === 'done' ? TONE.money : TONE.agent
    const stats = w.ctx + ' ' + ctx + '% · ' + compact(a.tokens) + ' · ≈' + moneyTight(a.usd) + ' · ' + clock(ranFor(a, at))
    return (
      <Box key={a.id} flexDirection="column" marginBottom={1} alignItems={rtl ? 'flex-end' : undefined}>
        <Box flexDirection={dir} columnGap={1}>
          {Svg ? <Svg source={meterSvg(frame, a.status)} alt={a.status} width={20} height={16} /> : <Text color={tone}>{meterText(frame, live)}</Text>}
          <Text bold wrap="truncate-end">{a.description || a.type}</Text>
          <Text color={tone}>{GLYPH[a.status]}</Text>
        </Box>
        <Text dimColor wrap="truncate-end">{a.type + ' · ' + modelLine(a) + (a.repeat > 1 ? ' · ' + w.repeat + ' ' + a.repeat : '')}</Text>
        {Svg ? (
          <Box flexDirection="column" rowGap={0} alignItems={rtl ? 'flex-end' : 'flex-start'}>
            <Text dimColor wrap="truncate-end">{stats}</Text>
            <Svg source={barSvg(live ? ctx : 100, a.status)} alt={w.ctx + ' ' + ctx + '%'} width={120} height={6} />
          </Box>
        ) : (
          <Box flexDirection={dir} columnGap={1}>
            <Text color={live ? TONE.muted : tone}>{textBar(live ? ctx : 100, barWidth)}</Text>
            <Text dimColor wrap="truncate-end">{stats}</Text>
          </Box>
        )}
      </Box>
    )
  }

  const header = (
    <Box flexDirection={dir} columnGap={2} alignItems="center">
      <Text dimColor wrap="truncate-end">{summary}</Text>
      <Box flexGrow={1} />
      <Button key="compact" label={v.isCompact ? w.expand : w.collapse} plain onPress={() => update($, view, p => ({ ...p, isCompact: !p.isCompact }))} />
    </Box>
  )

  if (v.isCompact) {
    return (
      <Box flexDirection="column">
        {header}
        <Text wrap="truncate-end">
          {running.concat(finished).map(a => (
            <Text key={a.id} color={a.status === 'failed' ? TONE.red : a.status === 'done' ? TONE.money : TONE.agent}>
              {GLYPH[a.status] + ' '}
            </Text>
          ))}
        </Text>
      </Box>
    )
  }

  return (
    <Box flexDirection="column" alignItems={rtl ? 'flex-end' : undefined}>
      {header}
      {all.length === 0 ? <Text dimColor>{w.empty}</Text> : null}
      {running.length > 0 ? <Text dimColor>{w.running + ' · ' + running.length}</Text> : null}
      {running.map(block)}
      {finished.length > 0 ? (
        <Box flexDirection={dir}>
        <Button
          key="done"
          label={(v.isDoneHidden ? (rtl ? '◂' : '▸') : '▾') + ' ' + w.finished + ' · ' + finished.length}
          plain
          onPress={() => update($, view, p => ({ ...p, isDoneHidden: !p.isDoneHidden }))}
        />
        </Box>
      ) : null}
      {v.isDoneHidden ? null : finished.map(block)}
    </Box>
  )
}
