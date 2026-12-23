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
  /** Ngưỡng màu đếm ngược, giây; useTtl đặt lại theo tuổi thọ cache engine báo. */
  amberS: 1200,
  redS: 600,
  /** Mốc phút báo cache sắp hết. */
  remindAt: [10, 5] as number[],
  /** Đếm mm:ss suốt: người dùng chọn (countdown: seconds) hoặc cache chỉ sống 5 phút. */
  isSecondly: false,
  wantsSeconds: false,
  isLimitsOn: true,
  isShareOn: true,
  isAlertsOn: true,
  budgetUsd: null as number | null,
  /** Lệch giờ cho ngày của /spend; null: tin múi giờ của môi trường. */
  utcOffsetH: null as number | null,
  /** Ngắt status line thành nhiều dòng khi dài hơn bề ngang terminal. */
  isStatusWrapOn: true,
}

/** Ngưỡng màu, mốc nhắc và cách đếm hợp với tuổi thọ cache. */
export const useTtl = (ttl: '5m' | '1h'): void => {
  const short = ttl === '5m'
  OPT.amberS = short ? 120 : 1200
  OPT.redS = short ? 60 : 600
  OPT.remindAt = short ? [1] : [10, 5]
  OPT.isSecondly = short || OPT.wantsSeconds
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
  OPT.wantsSeconds = o.countdown === 'seconds'
  useTtl('1h')
  OPT.isLimitsOn = o.limits !== 'off'
  OPT.isShareOn = o.agentShare !== 'off'
  OPT.isAlertsOn = o.alerts !== 'off'
  const budget = Number(o.budgetUsd)
  OPT.budgetUsd = o.budgetUsd !== '' && Number.isFinite(budget) && budget > 0 ? budget : null
  const off = Number(o.utcOffset)
  OPT.utcOffsetH = o.utcOffset === undefined || o.utcOffset === '' || o.utcOffset === 'auto' || !Number.isFinite(off) ? null : off
  OPT.isStatusWrapOn = o.statusWrap !== 'off'
}
