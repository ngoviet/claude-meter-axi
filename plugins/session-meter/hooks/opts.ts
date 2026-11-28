// Tuỳ chọn đã kiểm, đọc một lần lúc register. Hàm nhận `$` phải nằm ở cấp đầu tệp nên
// không thấy biến trong register; chúng đọc object OPT này.
import type { Lang } from './text'

/** Mã khung Agents. */
export const PANE_ID = 'session-meter-agents'

export const OPT = {
  lang: 'en' as Lang,
  /** Giá trị gốc của tuỳ chọn language, để dò lại ở session.start khi là auto. */
  langOption: 'auto' as string,
  isBandOn: true,
  panel: 'auto' as 'auto' | 'manual' | 'off',
  isRowOn: true,
  /** TTL cache luồng chính, ms. */
  ttlMs: 3_600_000,
  /** Ngưỡng màu đếm ngược, giây. */
  amberS: 1200,
  redS: 600,
  /** Mốc phút báo cache sắp hết. */
  remindAt: [10, 5] as number[],
  isSecondly: false,
  isLimitsOn: true,
  isShareOn: true,
  isAlertsOn: true,
  budgetUsd: null as number | null,
  /** Lệch giờ cho ngày của /spend; null: tin múi giờ của môi trường. */
  utcOffsetH: null as number | null,
  /** Hệ số giá ghi cache của subagent so với giá input. */
  agentWriteMult: 1.25,
  /** Ngắt status line thành nhiều dòng khi dài hơn bề ngang terminal. */
  isStatusWrapOn: true,
}

const LANGS: readonly string[] = ['en', 'vi', 'ru', 'he']

export const readOptions = (o: Record<string, unknown>): void => {
  const lang = typeof o.language === 'string' ? o.language : 'auto'
  OPT.langOption = lang
  // Ngôn ngữ chọn cứng áp ngay, trước cả session.start.
  OPT.lang = (LANGS.includes(lang) ? lang : 'en') as Lang
  OPT.isBandOn = o.band !== 'off'
  OPT.panel = o.panel === 'off' ? 'off' : o.panel === 'manual' ? 'manual' : 'auto'
  OPT.isRowOn = o.rowCost !== 'off'
  const short = o.cacheTtl === '5m'
  OPT.ttlMs = short ? 300_000 : 3_600_000
  OPT.amberS = short ? 120 : 1200
  OPT.redS = short ? 60 : 600
  OPT.remindAt = short ? [1] : [10, 5]
  OPT.isSecondly = short || o.countdown === 'seconds'
  OPT.isLimitsOn = o.limits !== 'off'
  OPT.isShareOn = o.agentShare !== 'off'
  OPT.isAlertsOn = o.alerts !== 'off'
  const budget = Number(o.budgetUsd)
  OPT.budgetUsd = o.budgetUsd !== '' && Number.isFinite(budget) && budget > 0 ? budget : null
  const off = Number(o.utcOffset)
  OPT.utcOffsetH = o.utcOffset === undefined || o.utcOffset === '' || o.utcOffset === 'auto' || !Number.isFinite(off) ? null : off
  OPT.agentWriteMult = o.subagentCacheTtl === '1h' ? 2 : 1.25
  OPT.isStatusWrapOn = o.statusWrap !== 'off'
}
