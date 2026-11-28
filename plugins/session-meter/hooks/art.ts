// Hình vẽ: biểu tượng của thanh (desktop) và đồng hồ mức nhảy theo nhịp cho agent đang chạy.
// Mọi chuỗi SVG dựng một lần rồi nhớ lại, để vẽ lại không tạo chuỗi mới.

/** Màu chữ và viền: khoá theme của Claude Code, tự theo theme sáng/tối. */
export const TONE = { speed: 'suggestion', money: 'success', cache: 'planMode', amber: 'warning', red: 'error', agent: 'claude', muted: 'inactive' } as const

// Hex chỉ dùng trong SVG (desktop vẽ trên nền của app).
const HEX = { speed: '#7c83f2', money: '#3f9d63', cache: '#3c9fa0', amber: '#d9962e', red: '#d4694f', track: '#8c9196', agent: '#c96f4a', ctx: '#4d93c7' }

const svg = (w: number, h: number, body: string) =>
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + ' ' + h + '" width="' + w + '" height="' + h + '">' + body + '</svg>'

/** Tia chớp: tốc độ. */
export const SPEED_SVG = svg(24, 24, '<path d="M13.5 2.5 5.5 13.5h5.5l-1.5 8 8-11h-5.5z" fill="' + HEX.speed + '"/>')

/** Đồng xu có hai vạch: chi phí. */
export const MONEY_SVG = svg(24, 24, '<circle cx="12" cy="12" r="9" fill="none" stroke="' + HEX.money + '" stroke-width="2.2"/><path d="M8.5 10h7M8.5 14h7" stroke="' + HEX.money + '" stroke-width="2" stroke-linecap="round"/>')

/** Đồng hồ bấm giờ: cache, ba màu theo mức. */
const timer = (c: string) =>
  svg(24, 24, '<circle cx="12" cy="13.5" r="8" fill="none" stroke="' + c + '" stroke-width="2"/><path d="M10 3h4M12 13.5V9" stroke="' + c + '" stroke-width="2" stroke-linecap="round"/>')
export const CACHE_SVG = { calm: timer(HEX.cache), amber: timer(HEX.amber), red: timer(HEX.red) }

const memo = <T,>(make: (k: number) => T) => {
  const seen = new Map<number, T>()
  return (k: number): T => {
    let v = seen.get(k)
    if (v === undefined) {
      v = make(k)
      seen.set(k, v)
    }
    return v
  }
}

/** Hình quạt đầy theo phần trăm context (nhớ theo bậc 5%). */
const pieOf = memo(step => {
  const p = Math.min(100, step * 5)
  const a = (p / 100) * 2 * Math.PI
  const x = 12 + 8 * Math.sin(a)
  const y = 12 - 8 * Math.cos(a)
  const color = p >= 85 ? HEX.red : p >= 70 ? HEX.amber : HEX.ctx
  const wedge = p >= 100 ? '<circle cx="12" cy="12" r="8" fill="' + color + '"/>' : p <= 0 ? '' : '<path d="M12 12V4A8 8 0 ' + (p > 50 ? 1 : 0) + ' 1 ' + x.toFixed(2) + ' ' + y.toFixed(2) + 'z" fill="' + color + '"/>'
  return svg(24, 24, '<circle cx="12" cy="12" r="9.5" fill="none" stroke="' + HEX.track + '" stroke-opacity="0.5" stroke-width="1.5"/>' + wedge)
})
export const contextSvg = (percent: number): string => pieOf(Math.round(Math.max(0, Math.min(100, percent)) / 5))

/** Thanh ngang 0..100 (khung Agents, desktop), nhớ theo phần trăm nguyên và màu. */
const BAR_COLORS = [HEX.track, HEX.money, HEX.red]
const barOf = memo(key => {
  const p = key % 1000
  const color = BAR_COLORS[Math.floor(key / 1000)] ?? HEX.track
  const w = Math.round((p / 100) * 120)
  return svg(120, 6, '<rect width="120" height="6" rx="3" fill="' + HEX.track + '" fill-opacity="0.25"/>' + (w > 0 ? '<rect width="' + w + '" height="6" rx="3" fill="' + color + '"/>' : ''))
})
export const barSvg = (percent: number, status: 'running' | 'done' | 'failed'): string =>
  barOf((status === 'done' ? 1000 : status === 'failed' ? 2000 : 0) + Math.round(Math.max(0, Math.min(100, percent))))

// Đồng hồ mức (VU meter) ba cột nhảy theo nhịp cho agent đang chạy; agent xong đứng yên.
const LEVELS = [
  [1, 3, 2], [2, 4, 3], [3, 5, 2], [4, 3, 4], [5, 2, 3], [3, 1, 5], [2, 3, 4], [1, 4, 2],
] as const
export const FRAME_COUNT = LEVELS.length

const BLOCKS = ' ▁▂▃▄▅▆▇'
/** Khung chữ cho terminal: ba ký tự khối. */
export const meterText = (frame: number, isRunning: boolean): string => {
  const lv = isRunning ? LEVELS[frame % FRAME_COUNT]! : [5, 5, 5]
  return lv.map(v => BLOCKS[Math.min(7, v + 1)]).join('')
}

// Khoá nhớ: 0..FRAME_COUNT-1 là các khung đang chạy, FRAME_COUNT là xong, FRAME_COUNT+1 là lỗi.
const meterOf = memo(key => {
  const isRunning = key < FRAME_COUNT
  const lv = isRunning ? LEVELS[key]! : key === FRAME_COUNT ? [5, 5, 5] : [1, 1, 1]
  const color = isRunning ? HEX.agent : key === FRAME_COUNT ? HEX.money : HEX.red
  const bars = lv.map((v, i) => {
    const h = 2 + v * 2.4
    return '<rect x="' + (2 + i * 6) + '" y="' + (16 - h).toFixed(1) + '" width="4" height="' + h.toFixed(1) + '" rx="1" fill="' + color + '"/>'
  })
  return svg(20, 16, bars.join(''))
})
/** Khung SVG cho desktop theo trạng thái agent. */
export const meterSvg = (frame: number, status: 'running' | 'done' | 'failed'): string =>
  meterOf(status === 'running' ? frame % FRAME_COUNT : status === 'done' ? FRAME_COUNT : FRAME_COUNT + 1)
