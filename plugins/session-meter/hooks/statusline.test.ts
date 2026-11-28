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

test('" · " also separates, and each line of a two-line output wraps on its own', async () => {
  const out = wrapStatus('short\nalpha · beta · gamma', 12, 5)
  expect(out).toBe('short\nalpha · beta' + E + '[0m\ngamma')
})
