// F: dưới hàng gọi Agent trong transcript, một dòng model · token · chi phí · thời gian của
// đúng subagent đó. Không đọc `now` (đổi mỗi giây): dòng chỉ vẽ lại khi có request mới.
import { atom, read } from 'claude-code'
import type { MatchedHook } from 'claude-code'

import type { Agent } from '../types'
import { clock, compact, moneyTight } from './fmt'
import { OPT } from './opts'
import { modelLine, ranFor } from './panel'

const agents = atom({ plugin: 'session-meter', key: 'agents' } as const, [] as Agent[])

type RowHook = MatchedHook<'ui.render', { component: 'ToolUse' }>

export async function drawAgentRow($: Parameters<RowHook>[0], e: Parameters<RowHook>[1], next: Parameters<RowHook>[2]): Promise<Awaited<ReturnType<RowHook>>> {
  if (!OPT.isRowOn || e.props.tool !== 'Agent') return next(e)
  const a = (await read($, agents)).find(x => x.toolUseId === e.props.tool_use_id)
  if (!a || (a.requests === 0 && a.status === 'running')) return next(e)
  const { Box, Text } = $.ui.resolve(e)
  const row = await next(e)
  const line = modelLine(a) + ' · ' + compact(a.tokens) + ' tok · ≈' + moneyTight(a.usd) + ' · ' + clock(ranFor(a, await $.clock.now()))
  return (
    <Box flexDirection="column">
      {row}
      <Text dimColor wrap="truncate-end">{'  ' + line}</Text>
    </Box>
  )
}
