// Xuống dòng cho status line: lệnh statusLine không biết terminal rộng bao nhiêu (dữ liệu nó
// nhận không có số cột), còn hook StatusLine thì biết. Dòng dài hơn bề ngang được ngắt ở các dấu
// phân cách " | " hoặc " · " thành nhiều dòng, tối đa maxRows; dòng vừa thì để nguyên.
import type { MatchedHook } from 'claude-code'

import { OPT } from './opts'

type StatusHook = MatchedHook<'ui.render', { component: 'StatusLine' }>

const ESC = String.fromCharCode(27)
/** SGR (màu, đậm, mờ) và OSC 8 (link): không chiếm cột. */
const CONTROL = new RegExp(ESC + '\\[[0-9;]*m|' + ESC + '\\]8;[^' + ESC + String.fromCharCode(7) + ']*(?:' + ESC + '\\\\|' + String.fromCharCode(7) + ')', 'g')
/** Dấu phân cách nhìn thấy được, kể cả mã màu bọc quanh nó: " | " hay " · ". */
const SEPARATOR = new RegExp(' (?:' + ESC + '\\[[0-9;]*m)*[|·](?:' + ESC + '\\[[0-9;]*m)* ', 'g')
const RESET = ESC + '[0m'

const COLOUR = new RegExp(ESC + '\\[[0-9;]*m', 'g')

/** Mã màu còn hiệu lực ở cuối chuỗi: mọi mã đứng sau lần đặt lại gần nhất. */
const openColours = (s: string): string => {
  let open = ''
  for (const [code] of s.matchAll(COLOUR)) open = /^.\[0*(?:;|m)/.test(code) ? (/^.\[0*m$/.test(code) ? '' : code) : open + code
  return open
}

/** Số cột một ký tự chiếm: 0 cho dấu kết hợp và bộ chọn biến thể, 2 cho emoji và chữ CJK. */
const cellsOf = (cp: number): number => {
  if (cp === 0x200d || (cp >= 0x300 && cp <= 0x36f) || (cp >= 0xfe00 && cp <= 0xfe0f)) return 0
  if (cp >= 0x1f000 || (cp >= 0x1100 && cp <= 0x115f) || (cp >= 0x2e80 && cp <= 0xa4cf) || (cp >= 0xac00 && cp <= 0xd7a3) || (cp >= 0xf900 && cp <= 0xfaff) || (cp >= 0xff00 && cp <= 0xff60)) return 2
  return 1
}

/** Bề ngang nhìn thấy của một chuỗi, bỏ qua mã điều khiển. */
export const widthOf = (s: string): number => {
  let n = 0
  for (const ch of s.replace(CONTROL, '')) n += cellsOf(ch.codePointAt(0) ?? 0)
  return n
}

/**
 * Ngắt mỗi dòng của text cho vừa columns cột. Các đoạn giữa hai dấu phân cách được xếp lần lượt
 * vào một dòng tới khi đầy; dấu phân cách ở chỗ ngắt bị bỏ, màu đang mở thì mang sang dòng sau. Một
 * đoạn tự nó dài hơn columns giữ nguyên để engine cắt ở mép. Trả về null khi không cần đổi gì.
 */
export const wrapStatus = (text: string, columns: number, maxRows: number): string | null => {
  if (columns < 10 || maxRows < 2) return null
  const out: string[] = []
  let changed = false
  const lines = text.split('\n')
  for (const [k, line] of lines.entries()) {
    const lastRow = maxRows - (lines.length - k)
    if (widthOf(line) <= columns) {
      out.push(line)
      continue
    }
    const parts: string[] = []
    const seps: string[] = []
    let from = 0
    for (const m of line.matchAll(SEPARATOR)) {
      parts.push(line.slice(from, m.index))
      seps.push(m[0])
      from = (m.index ?? 0) + m[0].length
    }
    parts.push(line.slice(from))
    if (parts.length < 2) {
      out.push(line)
      continue
    }
    let row = parts[0] ?? ''
    for (let i = 1; i < parts.length; i++) {
      const joined = row + (seps[i - 1] ?? ' ') + (parts[i] ?? '')
      if (widthOf(joined) <= columns || out.length >= lastRow) row = joined
      else {
        changed = true
        out.push(row + RESET)
        row = openColours(row + (seps[i - 1] ?? '')) + (parts[i] ?? '')
      }
    }
    out.push(row)
  }
  return changed ? out.join('\n') : null
}

export async function drawStatusLine($: Parameters<StatusHook>[0], e: Parameters<StatusHook>[1], next: Parameters<StatusHook>[2]): Promise<Awaited<ReturnType<StatusHook>>> {
  const text = e.props.text
  if (!OPT.isStatusWrapOn || e.props.isManaged || text === null) return next(e)
  const wrapped = wrapStatus(text, e.props.columns, e.props.maxRows)
  return wrapped === null ? next(e) : next({ ...e, props: { ...e.props, text: wrapped } })
}
