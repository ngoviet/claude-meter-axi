// Bảng giá model (USD cho mỗi triệu token) và cửa sổ context. Engine chỉ báo token cho từng
// request, không báo tiền, nên chi phí của subagent và phần chia G là ước tính theo bảng này.
// Nguồn: skill claude-api đi kèm Claude Code 2.1.332, đối chiếu 28/11/2026.
import { OPT } from './opts'

type Rate = { input: number; output: number; read: number }

// Đúng bản phát hành đứng trước, họ model đứng sau; không khớp gì thì tính như Opus 5.5.
const RATES: [RegExp, Rate][] = [
  [/(fable|mythos)-5-2/, { input: 8, output: 40, read: 0.2 }],
  [/opus-5-5/, { input: 4, output: 20, read: 0.2 }],
  [/sonnet-5-5/, { input: 2, output: 10, read: 0.1 }],
  [/haiku-5-5/, { input: 0.1, output: 0.5, read: 0.01 }],
  [/fable|mythos/, { input: 10, output: 50, read: 1 }],
  [/opus/, { input: 5, output: 25, read: 0.5 }],
  [/sonnet/, { input: 3, output: 15, read: 0.3 }],
  [/haiku/, { input: 1, output: 5, read: 0.1 }],
]
const DEFAULT_RATE: Rate = { input: 4, output: 20, read: 0.2 }
/** Haiku 5.5 có giá riêng cho request mà prompt (input + đọc + ghi cache) quá 100K token. */
const HAIKU_LONG: Rate = { input: 0.5, output: 2.5, read: 0.05 }

export type Usage = {
  input_tokens: number
  output_tokens: number
  cache_read_input_tokens: number
  cache_creation_input_tokens: number
}

const n = (v: number | undefined): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)

export const tokensOf = (u: Usage): number =>
  n(u.input_tokens) + n(u.output_tokens) + n(u.cache_read_input_tokens) + n(u.cache_creation_input_tokens)

const rateOf = (model: string, prompt: number | null): Rate => {
  const id = model.toLowerCase()
  if (prompt !== null && prompt > 100_000 && id.includes('haiku-5-5')) return HAIKU_LONG
  for (const [re, rate] of RATES) if (re.test(id)) return rate
  return DEFAULT_RATE
}

/**
 * USD của một usage. `writeMult`: giá ghi cache so với giá input (1,25 loại 5 phút, 2 loại 1 giờ).
 * `perRequest`: usage của một request (bậc giá theo độ dài prompt áp được); false cho tổng cả lượt.
 */
export const priceOf = (model: string, u: Usage, writeMult: number, perRequest: boolean): number => {
  const prompt = n(u.input_tokens) + n(u.cache_read_input_tokens) + n(u.cache_creation_input_tokens)
  const r = rateOf(model, perRequest ? prompt : null)
  return (n(u.input_tokens) * r.input + n(u.output_tokens) * r.output + n(u.cache_read_input_tokens) * r.read + n(u.cache_creation_input_tokens) * r.input * writeMult) / 1e6
}

/** Giá ghi cache của luồng chính theo TTL đã chọn. */
export const mainWriteMult = (): number => (OPT.ttlMs > 300_000 ? 2 : 1.25)

/** Cửa sổ context: Claude 3 và Haiku 4.x 200K, còn lại 1M. */
export const contextOf = (model: string): number => (/claude-3|haiku-4/i.test(model) ? 200_000 : 1_000_000)

/** "claude-opus-5-5[1m]" thành "Opus 5.5". */
const FAMILIES = ['fable', 'mythos', 'opus', 'sonnet', 'haiku']

export const shortModel = (id: string): string => {
  const parts = id.toLowerCase().replace(/\[[^\]]*\]$/, '').split('-')
  const at = parts.findIndex(p => FAMILIES.includes(p))
  if (at === -1) return id.replace(/^claude-/, '').replace(/\[[^\]]*\]$/, '') || '?'
  const family = parts[at]!
  const major = parts[at + 1]
  // Số phụ là một hai chữ số; mã ngày (20250929) không phải số phụ.
  const minor = parts[at + 2] !== undefined && /^\d{1,2}$/.test(parts[at + 2]!) ? parts[at + 2] : undefined
  const name = family.charAt(0).toUpperCase() + family.slice(1)
  return major !== undefined && /^\d+$/.test(major) ? name + ' ' + major + (minor ? '.' + minor : '') : name
}
