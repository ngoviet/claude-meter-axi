// Xuống dòng cho status line: ngắt ở dấu phân cách theo bề ngang nhìn thấy (bỏ mã màu, emoji
// chiếm 2 cột), giữ nguyên dòng vừa, và hook chuyển text đã ngắt cho engine.
import { expect, test } from 'claude-code/testing'

import { widthOf, wrapStatus } from './statusline'

const E = String.fromCharCode(27)
const dim = (s: string) => E + '[2m' + s + E + '[0m'
const plain = (s: string) => s.replace(new RegExp(E + '\\[[0-9;]*m', 'g'), '')

test('visible width skips colours and counts an emoji as two cells', async () => {
  expect(widthOf(E + '[1m' + 'abc' + E + '[0m')).toBe(3)
  expect(widthOf('📁 D:')).toBe(5)
  expect(widthOf('Việt')).toBe(4)
})

test('a line that fits is left alone', async () => {
  expect(wrapStatus('a | b | c', 20, 5)).toBe(null)
})

test('a long line breaks at " | " and drops the separator at each break', async () => {
  // Hàng 1 "model effort medium" (19 cột), thêm " | 📁 D:\\code\\demo" thành 35 cột: vượt 30.
  const line = 'model effort medium' + ' ' + dim('|') + ' ' + '📁 D:\\code\\demo' + ' ' + dim('|') + ' ' + 'cache 96%'
  const out = wrapStatus(line, 30, 5)
  expect(out === null ? null : out.split('\n').map(plain)).toEqual(['model effort medium', '📁 D:\\code\\demo | cache 96%'])
})

test('a segment wider than the terminal stays whole for the engine to cut', async () => {
  const out = wrapStatus('aaaaaaaaaaaaaaaaaaaaaaaaa | b', 12, 5)
  expect(out === null ? null : out.split('\n').map(plain)).toEqual(['aaaaaaaaaaaaaaaaaaaaaaaaa', 'b'])
})

test('no separator, a one-row footer or a tiny width: nothing changes', async () => {
  expect(wrapStatus('x'.repeat(50), 20, 5)).toBe(null)
  expect(wrapStatus('aaaa | bbbb | cccc', 8, 1)).toBe(null)
  expect(wrapStatus('aaaa | bbbb', 5, 5)).toBe(null)
})

test('with two rows allowed, everything after the first break stays on the last row', async () => {
  // Hàng 1 "model opus" (10 cột) + " | D:\\code\\demo main" = 30 > 20 nên ngắt; đã tới hàng cuối
  // nên năm đoạn còn lại nằm chung, giữ " | ", để engine cắt ở mép.
  const line = 'model opus | D:\\code\\demo main | ctx 45% | cache 96% | 5h 30% | $1.20'
  expect(wrapStatus(line, 20, 2)).toBe('model opus' + E + '[0m\nD:\\code\\demo main | ctx 45% | cache 96% | 5h 30% | $1.20')
})

test('lines already in the text count toward the row limit', async () => {
  expect(wrapStatus('first\nmodel opus | D:\\code\\demo main', 20, 2)).toBe(null)
})

test('lines after a long line keep their rows within the limit', async () => {
  // Hai dòng gốc, maxRows 2: không còn hàng dư để ngắt dòng đầu.
  expect(wrapStatus('alpha · beta · gamma\nshort', 12, 2)).toBe(null)
  // maxRows 3 chừa một hàng cho "short": dòng đầu chỉ ngắt một lần, "gamma · delta" (13 cột) để engine cắt.
  expect(wrapStatus('alpha · beta · gamma · delta\nshort', 12, 3)).toBe('alpha · beta' + E + '[0m\ngamma · delta\nshort')
})

test('" · " also separates, and each line of a two-line output wraps on its own', async () => {
  const out = wrapStatus('short\nalpha · beta · gamma', 12, 5)
  expect(out).toBe('short\nalpha · beta' + E + '[0m\ngamma')
})

test('a colour that spans a break is carried onto the next row', async () => {
  const green = E + '[32m'
  expect(wrapStatus(green + 'alpha | beta' + E + '[0m', 10, 3)).toBe(green + 'alpha' + E + '[0m\n' + green + 'beta' + E + '[0m')
  // Màu mở trong chính dấu phân cách cũng thuộc về đoạn sau.
  expect(wrapStatus('alpha ' + dim('|') + green + ' beta', 10, 3)).toBe('alpha' + E + '[0m\n' + green + 'beta')
})
