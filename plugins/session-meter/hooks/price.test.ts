// Bảng giá: bậc theo độ dài prompt của Haiku 5.5, giá ghi cache, tên model gọn.
import { expect, test } from 'claude-code/testing'

import { contextOf, priceOf, shortModel } from './price'

const use = (input: number, output: number, read: number, write: number, hourly?: number) => ({ input_tokens: input, output_tokens: output, cache_read_input_tokens: read, cache_creation_input_tokens: write, ephemeral_1h_input_tokens: hourly })
const near = (a: number, b: number) => expect(Math.abs(a - b) < 1e-9).toBe(true)

test('Opus 5.5 at list price, one-hour cache writes at 2x input and the rest at 1.25x', async () => {
  near(priceOf('claude-opus-5-5', use(1_000_000, 0, 0, 0), true), 4)
  near(priceOf('claude-opus-5-5', use(0, 1_000_000, 0, 0), true), 20)
  near(priceOf('claude-opus-5-5', use(0, 0, 1_000_000, 0), true), 0.2)
  near(priceOf('claude-opus-5-5', use(0, 0, 0, 1_000_000), true), 5)
  near(priceOf('claude-opus-5-5', use(0, 0, 0, 1_000_000, 1_000_000), true), 8)
  near(priceOf('claude-opus-5-5', use(0, 0, 0, 1_000_000, 400_000), true), 6.2)
})

test('Haiku 5.5 takes the long-prompt tier only per request and above 100K', async () => {
  near(priceOf('claude-haiku-5-5', use(100_000, 0, 0, 0), true), 0.01)
  near(priceOf('claude-haiku-5-5', use(100_001, 0, 0, 0), true), 100_001 * 0.5 / 1e6)
  near(priceOf('claude-haiku-5-5', use(200_000, 0, 0, 0), false), 0.02)
  near(priceOf('claude-haiku-5-6', use(200_000, 0, 0, 0), true), 0.1)
})

test('Sonnet 5 costs $2/$10 like 5.5, not the $3/$15 of Sonnet 4.x', async () => {
  near(priceOf('claude-sonnet-5', use(1_000_000, 0, 0, 0), true), 2)
  near(priceOf('claude-sonnet-5', use(0, 1_000_000, 0, 0), true), 10)
  near(priceOf('claude-sonnet-5', use(0, 0, 1_000_000, 0), true), 0.2)
  near(priceOf('claude-sonnet-5-5', use(0, 0, 1_000_000, 0), true), 0.1)
  near(priceOf('claude-sonnet-4-6', use(1_000_000, 0, 0, 0), true), 3)
})

test('Opus 5.6 and Sonnet 5.6 keep the 5.5 prices, and so does a later release not listed yet', async () => {
  near(priceOf('claude-opus-5-6', use(1_000_000, 0, 0, 0), true), 4)
  near(priceOf('claude-opus-5-6', use(0, 1_000_000, 0, 0), true), 20)
  near(priceOf('claude-opus-5-6', use(0, 0, 1_000_000, 0), true), 0.2)
  near(priceOf('claude-sonnet-5-6', use(0, 0, 1_000_000, 0), true), 0.1)
  near(priceOf('claude-opus-5-7', use(1_000_000, 0, 0, 0), true), 4)
  near(priceOf('claude-opus-5', use(1_000_000, 0, 0, 0), true), 5)
})

test('Fable 5.1 and Mythos 5.1 read the cache at $0.25, Fable 5 at $1, Fable 5.2 at $0.20', async () => {
  near(priceOf('claude-fable-5-1', use(0, 0, 1_000_000, 0), true), 0.25)
  near(priceOf('claude-mythos-5-1', use(0, 0, 1_000_000, 0), true), 0.25)
  near(priceOf('claude-fable-5-1', use(1_000_000, 0, 0, 0), true), 10)
  near(priceOf('claude-fable-5', use(0, 0, 1_000_000, 0), true), 1)
  near(priceOf('claude-fable-5-2', use(0, 0, 1_000_000, 0), true), 0.2)
})

test('windows follow the Claude Code model table: 200K up to Opus 4.6 and Sonnet 4.x, 1M after, [1m] always 1M', async () => {
  for (const id of ['claude-opus-4-5', 'claude-opus-4-5-20251101', 'claude-opus-4-6', 'claude-opus-4-1-20250805', 'claude-opus-4-20250514', 'claude-sonnet-4-5-20250929', 'claude-sonnet-4-6', 'claude-sonnet-4-20250514', 'claude-haiku-4-5', 'claude-3-5-sonnet-20241022']) {
    expect(contextOf(id)).toBe(200_000)
  }
  for (const id of ['claude-opus-4-7', 'claude-opus-4-8', 'claude-opus-5', 'claude-opus-5-5', 'claude-sonnet-5', 'claude-sonnet-5-5', 'claude-haiku-5-5', 'claude-fable-5-2', 'claude-mythos-5-1', 'claude-future-9']) {
    expect(contextOf(id)).toBe(1_000_000)
  }
  for (const id of ['claude-opus-4-5[1m]', 'claude-sonnet-4-6[1m]', 'claude-sonnet-4-5[1m]']) expect(contextOf(id)).toBe(1_000_000)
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
