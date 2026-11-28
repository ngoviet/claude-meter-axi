// Thanh phía trên ô nhập. Mỗi mục có độ ưu tiên; thiếu chỗ thì lần lượt rút gọn hoặc bỏ mục
// kém quan trọng nhất cho tới khi vừa, nên thanh không bao giờ xuống dòng.
import { atom, read, update } from 'claude-code'
import type { MatchedHook, RenderChildren } from 'claude-code'

import type { Window } from '../types'
import { CACHE_SVG, MONEY_SVG, SPEED_SVG, TONE, contextSvg } from './art'
import { countdownLevel, countdownText } from './cache'
import { duration, money } from './fmt'
import { COUNTDOWN0, METER0, VIEW0 } from './initial'
import { agentShare } from './ledger'
import { LIMIT_MARKS } from './alerts'
import { windowLabel } from './limits'
import { OPT } from './opts'
import { words } from './text'

const meter = atom({ plugin: 'session-meter', key: 'meter' } as const, METER0)
const countdown = atom({ plugin: 'session-meter', key: 'countdown' } as const, COUNTDOWN0)
const windows = atom({ plugin: 'session-meter', key: 'windows' } as const, [] as Window[])
const view = atom({ plugin: 'session-meter', key: 'view' } as const, VIEW0)

/** Bề rộng và các mục đã hiện ở lần vẽ gần nhất, cho /hud width. */
export const lastBand = { columns: null as number | null, kept: [] as string[] }

/** Một mục của thanh: id, bề rộng (ô), và bản gọn nếu có. */
type Piece = { id: string; full: number; short?: number; isShort: boolean; isOn: boolean }

/**
 * Thứ tự hy sinh khi thiếu chỗ: rút gọn trước, bỏ sau. Không bao giờ bỏ chi phí lượt, cache,
 * context.
 */
const SACRIFICE: [id: string, how: 'short' | 'drop'][] = [
  ['turn', 'short'],
  ['share', 'drop'],
  ['week', 'drop'],
  ['speed', 'short'],
  ['cost', 'short'],
  ['spend', 'drop'],
  ['speed', 'drop'],
  ['five', 'drop'],
  ['turn', 'drop'],
]

const GAP = 2

/**
 * `frame`: phần không thuộc mục nào: lề hai bên (2), viền khi cache sắp hết (2), khoảng đệm
 * co giãn trước context cùng hai khe của nó, và nút ×.
 */
export const fit = (pieces: Piece[], columns: number, frame: number): Piece[] => {
  const width = () => pieces.filter(p => p.isOn).reduce((s, p, i) => s + (p.isShort ? (p.short ?? p.full) : p.full) + (i > 0 ? GAP : 0), frame)
  for (const [id, how] of SACRIFICE) {
    if (width() <= columns) break
    const p = pieces.find(x => x.id === id && x.isOn)
    if (!p) continue
    if (how === 'short' && p.short !== undefined) p.isShort = true
    if (how === 'drop') p.isOn = false
  }
  return pieces
}

const limitTone = (w: Window): string | undefined =>
  w.percent >= LIMIT_MARKS[1]! ? TONE.red : w.percent >= LIMIT_MARKS[0]! || w.etaMs !== null ? TONE.amber : undefined

type BandHook = MatchedHook<'ui.render', { component: 'AbovePrompt' }>

export async function drawBand($: Parameters<BandHook>[0], e: Parameters<BandHook>[1], next: Parameters<BandHook>[2]): Promise<Awaited<ReturnType<BandHook>>> {
  const m = await read($, meter)
  if (!OPT.isBandOn || e.props.hasSurvey || m.turn === 0 || (await read($, view)).isBandHidden) return next(e)

  const w = words()
  const ui = $.ui.resolve(e)
  const { Box, Text, Button } = ui
  // Terminal cũng có Svg trong bảng phần tử nhưng vẽ thành ô trống, nên chỉ dùng ngoài terminal.
  const Svg = e.surface !== 'terminal' && 'Svg' in ui ? ui.Svg : null

  const cd = await read($, countdown)
  const level = e.props.isWorking || cd.left === null ? null : countdownLevel(cd.left)
  const cacheLabel = e.props.isWorking ? '…' : cd.left === null ? '–' : countdownText(cd.left)
  const turnUsd = m.turnUsd === null ? '–' : money(m.turnUsd)
  const speedFull = m.speed === null ? '–' : m.speed + ' tok/s'
  const speedShort = m.speed === null ? '–' : m.speed + '/s'
  const share = OPT.isShareOn ? agentShare(m) : null
  const wins = OPT.isLimitsOn ? await read($, windows) : []
  const five = wins.find(x => x.kind === 'five_hour')
  const week = wins.find(x => x.kind === 'seven_day')
  const winText = (x: Window) => windowLabel(x.kind) + ' ' + x.percent + '%' + (x.etaMs !== null ? ' ⚠' + duration(x.etaMs) : '')

  // Bề rộng ước theo ô: biểu tượng SVG 20px chiếm khoảng 3 ô trên desktop, ký hiệu ⚡ 2 ô.
  const ic = Svg ? 3 : 2
  const cacheTone0 = level === 'red' || level === 'amber'
  const pieces = fit(
    [
      { id: 'turn', full: w.turn.length + 1 + String(m.turn).length, short: 2 + String(m.turn).length, isShort: false, isOn: true },
      { id: 'speed', full: ic + 1 + speedFull.length, short: ic + 1 + speedShort.length, isShort: false, isOn: true },
      { id: 'cost', full: ic + 1 + turnUsd.length, isShort: false, isOn: true },
      { id: 'spend', full: 2 + money(m.totalUsd).length - GAP + 1, isShort: false, isOn: true },
      { id: 'cache', full: ic + 1 + cacheLabel.length, isShort: false, isOn: true },
      { id: 'five', full: five ? winText(five).length : 0, isShort: false, isOn: five !== undefined },
      { id: 'week', full: week ? winText(week).length : 0, isShort: false, isOn: week !== undefined },
      { id: 'share', full: share === null ? 0 : w.agentsShort.length + 2 + String(share).length, isShort: false, isOn: share !== null },
      { id: 'ctx', full: (Svg ? ic : 3) + 2 + String(m.context).length, isShort: false, isOn: true },
    ],
    e.props.bodyColumns,
    2 + (cacheTone0 ? 2 : 0) + 2 * GAP + GAP + 2,
  )
  const on = (id: string) => pieces.find(p => p.id === id)?.isOn === true
  const short = (id: string) => pieces.find(p => p.id === id)?.isShort === true
  lastBand.columns = e.props.bodyColumns
  lastBand.kept = pieces.filter(p => p.isOn).map(p => p.id)
  const icon = e.props.bodyColumns < 60 ? 16 : 20
  const cacheTone = level === 'red' ? TONE.red : level === 'amber' ? TONE.amber : undefined

  const item = (key: string, children: RenderChildren) => (
    <Box key={key} flexDirection="row" alignItems="center" columnGap={1} flexShrink={0}>
      {children}
    </Box>
  )
  const winItem = (x: Window) =>
    item(x.kind, [
      <Text key="l" dimColor>{windowLabel(x.kind)}</Text>,
      <Text key="p" bold color={limitTone(x)}>{x.percent + '%'}</Text>,
      x.etaMs !== null ? <Text key="e" color={TONE.amber}>{'⚠' + duration(x.etaMs)}</Text> : null,
    ])

  return (
    <Box
      flexDirection="row"
      alignItems="center"
      columnGap={GAP}
      flexWrap="nowrap"
      overflow="hidden"
      paddingX={1}
      {...(cacheTone ? { borderStyle: 'round', borderColor: cacheTone } : {})}
    >
      {on('turn') ? item('turn', [<Text key="l" dimColor>{short('turn') ? '#' : w.turn}</Text>, <Text key="n" bold>{String(m.turn)}</Text>]) : null}
      {on('speed')
        ? item('speed', [
            Svg ? <Svg key="i" source={SPEED_SVG} alt="speed" width={icon} height={icon} /> : <Text key="i" color={TONE.speed}>⚡</Text>,
            <Text key="v" bold>{short('speed') ? speedShort : speedFull}</Text>,
          ])
        : null}
      {item('cost', [
        Svg ? <Svg key="i" source={MONEY_SVG} alt="cost" width={icon} height={icon} /> : <Text key="i" color={TONE.money}>$</Text>,
        <Text key="v" bold color={TONE.money}>{turnUsd}</Text>,
        on('spend') ? <Text key="s" dimColor>{'/ ' + money(m.totalUsd)}</Text> : null,
      ])}
      {item('cache', [
        Svg ? <Svg key="i" source={CACHE_SVG[level ?? 'calm']} alt="cache" width={icon} height={icon} /> : <Text key="i" color={cacheTone ?? TONE.cache}>⧗</Text>,
        <Text key="v" bold color={cacheTone}>{cacheLabel}</Text>,
      ])}
      {five && on('five') ? winItem(five) : null}
      {week && on('week') ? winItem(week) : null}
      {share !== null && on('share') ? item('share', [<Text key="l" dimColor>{w.agentsShort}</Text>, <Text key="v" bold>{share + '%'}</Text>]) : null}
      <Box flexGrow={1} flexShrink={1} />
      {item('ctx', [
        Svg ? <Svg key="i" source={contextSvg(m.context)} alt={'context ' + m.context + '%'} width={icon} height={icon} /> : <Text key="i" dimColor>ctx</Text>,
        <Text key="v" bold>{m.context + '%'}</Text>,
      ])}
      <Button key="hide" label="×" role="dismiss" plain dimColor onPress={() => update($, view, v => ({ ...v, isBandHidden: true }))} />
    </Box>
  )
}
