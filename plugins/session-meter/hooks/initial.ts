// Giá trị đầu của state. Engine chỉ nhận atom khai trong chính tệp gọi read/update, nên tệp
// nào cũng tự khai atom; giá trị đầu để chung ở đây cho khớp nhau.
import type { Countdown, Meter, View } from '../types'

export const METER0: Meter = { turn: 0, speed: null, turnUsd: null, totalUsd: 0, startedAt: 0, startUsd: 0, usdAtTurn: 0, context: null, agentUsd: 0 }
export const COUNTDOWN0: Countdown = { expiresAt: null, left: null }
export const VIEW0: View = { isBandHidden: false, isCompact: false, isDoneHidden: false, hasAutoOpened: false }
