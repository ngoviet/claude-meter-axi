// Lệnh /hud: bật/tắt thanh, mở/đóng khung Agents, giả hạn cache, xem bề rộng.
import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import { lastBand } from './band'
import { fakeExpiry } from './cache'
import { VIEW0 } from './initial'
import { OPT } from './opts'
import { openPanel, togglePanel } from './panel'
import { words } from './text'

const view = atom({ plugin: 'session-meter', key: 'view' } as const, VIEW0)

export async function hudCommand($: EngineInterface, args: string): Promise<string> {
  const w = words()
  const [verb = '', value = ''] = args.trim().split(/\s+/)
  if (verb === 'help' || verb === '?') return w.hudHelp
  if (verb === 'panel' || verb === 'open') {
    if (OPT.panel === 'off') return w.panelOff
    if (verb === 'open') {
      await openPanel($)
      return w.panelOpened
    }
    return (await togglePanel($)) ? w.panelOpened : w.panelClosed
  }
  if (verb === 'demo') {
    const minutes = Number(value)
    if (!Number.isFinite(minutes) || minutes <= 0) return w.hudHelp
    await fakeExpiry($, Math.round(minutes * 60))
    await update($, view, v => ({ ...v, isBandHidden: false }))
    return w.demo(value)
  }
  if (verb === 'width') return lastBand.columns === null ? w.noBand : w.width(lastBand.columns, lastBand.kept.join(', '))
  if (verb === '' || verb === 'band') {
    if (!OPT.isBandOn) return w.bandOff
    const hidden = !(await read($, view)).isBandHidden
    await update($, view, v => ({ ...v, isBandHidden: hidden }))
    return hidden ? w.bandHidden : w.bandShown
  }
  return w.hudHelp
}
