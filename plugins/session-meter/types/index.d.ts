// Hợp đồng kiểu của mọi giá trị session-meter giữ trong $.state.

/** Số liệu của phiên mà thanh vẽ ra. */
export type Meter = {
  /** Số lượt của luồng chính. */
  turn: number
  /** Tốc độ ra chữ của câu trả lời gần nhất, token/giây; null khi chưa đo được. */
  speed: number | null
  /** Chi phí của lượt đang chạy hoặc vừa xong (USD, sổ của engine); null trước lượt đầu. */
  turnUsd: number | null
  /** Chi phí cả phiên (USD, sổ của engine). */
  totalUsd: number
  /** Lúc phiên mà sổ này thuộc về bắt đầu (startedAt của engine); 0 khi chưa đọc sổ lần nào. */
  startedAt: number
  /** Số đã có trong sổ khi mod đọc lần đầu: tiền của những lần mở trước, không tính lại. */
  startUsd: number
  /** totalUsd lúc lượt hiện tại bắt đầu. */
  usdAtTurn: number
  /** Phần trăm context đang dùng; null khi engine chưa có số (phiên mới, hoặc vừa /compact). */
  context: number | null
  /** Phần của subagent trong chi phí từ startUsd tới giờ (USD), để tính G. */
  agentUsd: number
}

/** Hạn cache prompt của luồng chính. */
export type Countdown = {
  expiresAt: number | null
  /** Giây còn lại đem vẽ (đã làm tròn theo chế độ đếm). */
  left: number | null
}

/** Một cửa sổ hạn mức gói như thanh vẽ. */
export type Window = {
  /** five_hour, seven_day, spend_limit… */
  kind: string
  percent: number
  /** ms tính từ epoch; null khi engine không báo. */
  resetsAt: number | null
  /** Còn bao lâu thì đầy theo tốc độ hiện tại; null khi không đầy trước giờ reset. */
  etaMs: number | null
}

/** Phép đo /token đang chạy. */
export type Tally = {
  label: string
  startedAt: number
  usdAtStart: number
  calls: number
  input: number
  cacheWrite: number
  cacheRead: number
  output: number
}

export type AgentStatus = 'running' | 'done' | 'failed'

/** Một subagent của phiên. */
export type Agent = {
  id: string
  agentId?: string
  /** Lệnh gọi Agent đã tạo nó, tức hàng của nó trong transcript. */
  toolUseId?: string
  type: string
  description: string
  model: string
  effort?: string
  status: AgentStatus
  startedAt: number
  endedAt?: number
  contextTokens: number
  contextMax: number
  tokens: number
  usd: number
  requests: number
  /** Lần thứ mấy một việc cùng mô tả được giao lại trong phiên. */
  repeat: number
}

/** Trạng thái hiển thị do người dùng bấm. */
export type View = {
  isBandHidden: boolean
  isCompact: boolean
  isDoneHidden: boolean
  hasAutoOpened: boolean
}

declare module 'claude-code' {
  interface PluginState {
    'session-meter': {
      meter: Meter
      countdown: Countdown
      busy: boolean
      notified: number
      windows: Window[]
      fired: string[]
      tally: Tally | null
      agents: Agent[]
      view: View
      now: number
    }
  }
}
