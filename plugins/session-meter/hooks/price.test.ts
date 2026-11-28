// Bảng giá: bậc theo độ dài prompt của Haiku 5.5, giá ghi cache, tên model gọn.
import { expect, test } from 'claude-code/testing'

import { contextOf, priceOf, shortModel } from './price'

const use = (input: number, output: number, read: number, write: number) => ({ input_tokens: input, output_tokens: output, cache_read_input_tokens: read, cache_creation_input_tokens: write })
const near = (a: number, b: number) => expect(Math.abs(a - b) < 1e-9).toBe(true)

test('Opus 5.5 at list price, cache writes at 1.25x or 2x input', async () => {
  near(priceOf('claude-opus-5-5', use(1_000_000, 0, 0, 0), 1.25, true), 4)
  near(priceOf('claude-opus-5-5', use(0, 1_000_000, 0, 0), 1.25, true), 20)
  near(priceOf('claude-opus-5-5', use(0, 0, 1_000_000, 0), 1.25, true), 0.2)
  near(priceOf('claude-opus-5-5', use(0, 0, 0, 1_000_000), 1.25, true), 5)
  near(priceOf('claude-opus-5-5', use(0, 0, 0, 1_000_000), 2, true), 8)
})

test('Haiku 5.5 takes the long-prompt tier only per request and above 100K', async () => {
  near(priceOf('claude-haiku-5-5', use(100_000, 0, 0, 0), 1.25, true), 0.01)
  near(priceOf('claude-haiku-5-5', use(100_001, 0, 0, 0), 1.25, true), 100_001 * 0.5 / 1e6)
  near(priceOf('claude-haiku-5-5', use(200_000, 0, 0, 0), 1.25, false), 0.02)
})

test('model names and context windows', async () => {
  expect(shortModel('claude-opus-5-5[1m]')).toBe('Opus 5.5')
  expect(shortModel('claude-fable-5-2')).toBe('Fable 5.2')
  expect(shortModel('claude-sonnet-4-5-20250929')).toBe('Sonnet 4.5')
  expect(shortModel('claude-haiku-4-20250101')).toBe('Haiku 4')
  expect(shortModel('gpt-x')).toBe('gpt-x')
  expect(contextOf('claude-haiku-4-5')).toBe(200_000)
  expect(contextOf('claude-opus-5-5')).toBe(1_000_000)
})
