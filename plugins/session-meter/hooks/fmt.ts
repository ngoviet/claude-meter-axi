// Định dạng số, tiền, token, thời gian.
import { OPT } from './opts'

const two = (n: number): string => (n < 10 ? '0' + n : String(n))
const NBSP = String.fromCharCode(160)

/** "$1.25" */
export const money = (usd: number): string => '$' + usd.toFixed(2)

/** Tiền gọn cho khung: "$0.05", "$12.4", "$130". */
export const moneyTight = (usd: number): string => {
  // Ngưỡng đặt ở chỗ làm tròn nhảy bậc (99,95 thành 100,0 và 9,995 thành 10,00), không ở 100 và 10.
  if (usd >= 99.95) return '$' + Math.round(usd)
  return '$' + (usd >= 9.995 ? usd.toFixed(1) : usd.toFixed(2))
}

/** Số nguyên có ngăn hàng nghìn theo ngôn ngữ: "12,345" (en, he), "12.345" (vi), khoảng trắng (ru). */
export const whole = (n: number): string => {
  const sep = OPT.lang === 'vi' ? '.' : OPT.lang === 'ru' ? NBSP : ','
  const s = String(Math.round(Math.abs(n)))
  let out = ''
  for (let i = 0; i < s.length; i++) {
    if (i > 0 && (s.length - i) % 3 === 0) out += sep
    out += s[i]
  }
  return (n < 0 ? '-' : '') + out
}

/** Token gọn: "840", "13k", "2.4M". */
export const compact = (n: number): string => {
  // 999 500 làm tròn thành 1000k; từ mép đó trở lên đã là triệu.
  const thousands = Math.round(n / 1000)
  if (n >= 1_000_000 || thousands >= 1000) return (n / 1_000_000).toFixed(1) + 'M'
  if (n >= 1000) return thousands + 'k'
  return String(Math.round(n))
}

/** Khoảng thời gian dài, theo phút: "7m", "2h05", "3d4h". */
export const duration = (ms: number): string => {
  const min = Math.max(0, Math.round(ms / 60_000))
  if (min < 60) return min + 'm'
  if (min < 1440) {
    const h = Math.floor(min / 60)
    const m = min - h * 60
    return h + 'h' + (m ? two(m) : '')
  }
  const hours = Math.round(min / 60)
  const d = Math.floor(hours / 24)
  const h = hours - d * 24
  return d + 'd' + (h ? h + 'h' : '')
}

/** Đồng hồ bấm giờ: "0:42", "12:05", "1:02:09". */
export const clock = (ms: number): string => {
  const total = Math.max(0, Math.round(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  return h > 0 ? h + ':' + two(m) + ':' + two(s) : m + ':' + two(s)
}

/** Đếm ngược mm:ss. */
export const mmss = (seconds: number): string => two(Math.floor(seconds / 60)) + ':' + two(seconds % 60)
