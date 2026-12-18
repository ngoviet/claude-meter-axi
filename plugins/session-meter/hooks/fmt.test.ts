// Định dạng số và ngày: các mép làm tròn.
import { expect, test } from 'claude-code/testing'

import { compact, moneyTight } from './fmt'
import { lastDays } from './spend'

test('moneyTight keeps its digit count where rounding crosses 10 and 100', async () => {
  expect(moneyTight(0.05)).toBe('$0.05')
  expect(moneyTight(9.994)).toBe('$9.99')
  expect(moneyTight(9.996)).toBe('$10.0')
  expect(moneyTight(12.44)).toBe('$12.4')
  expect(moneyTight(99.94)).toBe('$99.9')
  expect(moneyTight(99.96)).toBe('$100')
  expect(moneyTight(130.4)).toBe('$130')
})

test('compact never prints 1000k: it rolls over to M at the rounding edge', async () => {
  expect(compact(999)).toBe('999')
  expect(compact(1_000)).toBe('1k')
  expect(compact(999_499)).toBe('999k')
  expect(compact(999_500)).toBe('1.0M')
  expect(compact(999_999)).toBe('1.0M')
  expect(compact(1_000_000)).toBe('1.0M')
  expect(compact(2_449_999)).toBe('2.4M')
})

test('lastDays counts calendar days, so a short or long day never skips or repeats one', async () => {
  expect(lastDays('2026-03-11', 4)).toEqual(['2026-03-08', '2026-03-09', '2026-03-10', '2026-03-11'])
  expect(lastDays('2026-03-01', 3)).toEqual(['2026-02-27', '2026-02-28', '2026-03-01'])
  expect(lastDays('2028-03-01', 2)).toEqual(['2028-02-29', '2028-03-01'])
  expect(lastDays('2026-11-03', 1)).toEqual(['2026-11-03'])
})
