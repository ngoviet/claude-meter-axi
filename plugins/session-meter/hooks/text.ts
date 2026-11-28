// Chữ hiển thị: en, vi, ru, he. Thêm chữ mới thì thêm đủ bốn tiếng.
import type { EngineInterface } from 'claude-code'

import { OPT } from './opts'

export type Lang = 'en' | 'vi' | 'ru' | 'he'

type Words = {
  turn: string
  expired: string
  agentsShort: string
  cacheIn: (min: number) => string
  limitName: Record<string, string>
  contextHit: (p: number) => string
  limitHit: (name: string, p: number, reset: string) => string
  limitEta: (name: string, eta: string) => string
  budgetHit: (p: number, spent: string, budget: string) => string
  hudHelp: string
  bandShown: string
  bandHidden: string
  bandOff: string
  demo: (min: string) => string
  width: (cols: number, kept: string) => string
  noBand: string
  panelOpened: string
  panelClosed: string
  panelOff: string
  tallyStarted: (label: string) => string
  tallyAlready: (label: string) => string
  tallyNone: string
  tallyHead: (label: string, took: string) => string
  tallyLive: string
  tallyNote: string
  spendHead: (days: number) => string
  spendEmpty: string
  spendTotal: string
  spendTop: string
  paneTitle: string
  running: string
  finished: string
  empty: string
  repeat: string
  tokens: string
  collapse: string
  expand: string
  ctx: string
  effort: Record<string, string>
}

const EN: Words = {
  turn: 'turn',
  expired: 'expired',
  agentsShort: 'agents',
  cacheIn: m => `prompt cache expires in ${m} min`,
  limitName: { five_hour: '5-hour limit', seven_day: 'weekly limit', spend_limit: 'spend limit' },
  contextHit: p => `context at ${p}%`,
  limitHit: (n, p, r) => `${n} at ${p}%` + (r ? `, resets in ${r}` : ''),
  limitEta: (n, e) => `${n} fills in about ${e} at this pace`,
  budgetHit: (p, s, b) => `session cost ${s} is ${p}% of the ${b} budget`,
  hudHelp: '/hud: band on/off · /hud panel · /hud open · /hud demo <minutes> · /hud width',
  bandShown: 'Band shown.',
  bandHidden: 'Band hidden. /hud shows it again.',
  bandOff: 'The band is off in the plugin options (band: off).',
  demo: m => `Cache set to expire in ${m} min; the next answer resets it.`,
  width: (c, k) => `Band width ${c} columns; shown: ${k}.`,
  noBand: 'The band has not been drawn yet.',
  panelOpened: 'Agents panel opened.',
  panelClosed: 'Agents panel closed.',
  panelOff: 'The Agents panel is off in the plugin options (panel: off).',
  tallyStarted: l => `Measuring${l ? ' "' + l + '"' : ''}. /token shows the count, /token stop ends it.`,
  tallyAlready: l => `A measurement${l ? ' "' + l + '"' : ''} is running; /token stop ends it first.`,
  tallyNone: 'No measurement running. Start one with /token start [label].',
  tallyHead: (l, t) => `Task${l ? ' "' + l + '"' : ''}, ${t}`,
  tallyLive: 'still running',
  tallyNote: 'Tokens count every request of the main thread and of subagents. USD is the session ledger difference, an estimate at list prices.',
  spendHead: d => `Cost over the last ${d} days`,
  spendEmpty: 'No cost recorded yet.',
  spendTotal: 'Total',
  spendTop: 'Top projects',
  paneTitle: 'Agents',
  running: 'Running',
  finished: 'Finished',
  empty: 'No subagents in this session yet.',
  repeat: 'run',
  tokens: 'tokens',
  collapse: 'Compact',
  expand: 'Full',
  ctx: 'ctx',
  effort: { low: 'low', medium: 'medium', high: 'high', xhigh: 'xhigh', max: 'max' },
}

const VI: Words = {
  turn: 'lượt',
  expired: 'hết hạn',
  agentsShort: 'agent',
  cacheIn: m => `cache prompt hết hạn sau ${m} phút`,
  limitName: { five_hour: 'hạn mức 5 giờ', seven_day: 'hạn mức tuần', spend_limit: 'hạn mức chi tiêu' },
  contextHit: p => `context đã dùng ${p}%`,
  limitHit: (n, p, r) => `${n} đã dùng ${p}%` + (r ? `, đặt lại sau ${r}` : ''),
  limitEta: (n, e) => `${n} sẽ đầy sau khoảng ${e} với tốc độ này`,
  budgetHit: (p, s, b) => `chi phí phiên ${s}, bằng ${p}% ngân sách ${b}`,
  hudHelp: '/hud: bật/tắt thanh · /hud panel · /hud open · /hud demo <phút> · /hud width',
  bandShown: 'Đã hiện thanh.',
  bandHidden: 'Đã ẩn thanh. Gõ /hud để hiện lại.',
  bandOff: 'Thanh đang tắt trong tuỳ chọn của mod (band: off).',
  demo: m => `Giả cache hết hạn sau ${m} phút; câu trả lời kế tiếp đặt lại.`,
  width: (c, k) => `Thanh rộng ${c} cột; đang hiện: ${k}.`,
  noBand: 'Thanh chưa được vẽ lần nào.',
  panelOpened: 'Đã mở khung Agent.',
  panelClosed: 'Đã đóng khung Agent.',
  panelOff: 'Khung Agent đang tắt trong tuỳ chọn của mod (panel: off).',
  tallyStarted: l => `Bắt đầu đo${l ? ' "' + l + '"' : ''}. /token xem số, /token stop kết thúc.`,
  tallyAlready: l => `Đang có phép đo${l ? ' "' + l + '"' : ''}; /token stop để kết thúc trước.`,
  tallyNone: 'Chưa có phép đo nào. Bắt đầu bằng /token start [nhãn].',
  tallyHead: (l, t) => `Tác vụ${l ? ' "' + l + '"' : ''}, ${t}`,
  tallyLive: 'đang chạy',
  tallyNote: 'Token cộng mọi request của luồng chính và subagent. USD là chênh lệch sổ chi phí của phiên, ước tính theo giá niêm yết.',
  spendHead: d => `Chi phí ${d} ngày gần nhất`,
  spendEmpty: 'Chưa ghi được chi phí nào.',
  spendTotal: 'Tổng',
  spendTop: 'Dự án tốn nhất',
  paneTitle: 'Agent',
  running: 'Đang chạy',
  finished: 'Đã xong',
  empty: 'Phiên này chưa có subagent nào.',
  repeat: 'lần',
  tokens: 'token',
  collapse: 'Gọn',
  expand: 'Đủ',
  ctx: 'ctx',
  effort: { low: 'thấp', medium: 'trung bình', high: 'cao', xhigh: 'cao hơn', max: 'tối đa' },
}

const RU: Words = {
  turn: 'ход',
  expired: 'истёк',
  agentsShort: 'агенты',
  cacheIn: m => `кэш промпта истечёт через ${m} мин`,
  limitName: { five_hour: 'лимит 5 часов', seven_day: 'недельный лимит', spend_limit: 'лимит расходов' },
  contextHit: p => `контекст заполнен на ${p}%`,
  limitHit: (n, p, r) => `${n}: ${p}%` + (r ? `, сброс через ${r}` : ''),
  limitEta: (n, e) => `${n} закончится примерно через ${e} при таком темпе`,
  budgetHit: (p, s, b) => `стоимость сессии ${s}, это ${p}% бюджета ${b}`,
  hudHelp: '/hud: показать/скрыть полосу · /hud panel · /hud open · /hud demo <минуты> · /hud width',
  bandShown: 'Полоса показана.',
  bandHidden: 'Полоса скрыта. /hud вернёт её.',
  bandOff: 'Полоса выключена в настройках плагина (band: off).',
  demo: m => `Кэш истечёт через ${m} мин; следующий ответ сбросит это.`,
  width: (c, k) => `Ширина полосы ${c} колонок; показано: ${k}.`,
  noBand: 'Полоса ещё не рисовалась.',
  panelOpened: 'Панель агентов открыта.',
  panelClosed: 'Панель агентов закрыта.',
  panelOff: 'Панель агентов выключена в настройках плагина (panel: off).',
  tallyStarted: l => `Замер${l ? ' «' + l + '»' : ''} начат. /token покажет счёт, /token stop завершит.`,
  tallyAlready: l => `Замер${l ? ' «' + l + '»' : ''} уже идёт; сначала /token stop.`,
  tallyNone: 'Замер не идёт. Начните: /token start [метка].',
  tallyHead: (l, t) => `Задача${l ? ' «' + l + '»' : ''}, ${t}`,
  tallyLive: 'идёт',
  tallyNote: 'Токены считаются по всем запросам основного потока и субагентов. USD: разница по журналу стоимости сессии, оценка по прайсу.',
  spendHead: d => `Расходы за последние ${d} дн.`,
  spendEmpty: 'Расходов пока нет.',
  spendTotal: 'Итого',
  spendTop: 'Самые дорогие проекты',
  paneTitle: 'Агенты',
  running: 'Работают',
  finished: 'Готово',
  empty: 'В этой сессии субагентов пока нет.',
  repeat: 'запуск',
  tokens: 'токенов',
  collapse: 'Кратко',
  expand: 'Полностью',
  ctx: 'ctx',
  effort: { low: 'низкий', medium: 'средний', high: 'высокий', xhigh: 'очень высокий', max: 'максимум' },
}

const HE: Words = {
  turn: 'תור',
  expired: 'פג',
  agentsShort: 'סוכנים',
  cacheIn: m => `מטמון הפרומפט יפוג בעוד ${m} דק׳`,
  limitName: { five_hour: 'מכסת 5 שעות', seven_day: 'מכסה שבועית', spend_limit: 'מכסת הוצאה' },
  contextHit: p => `ההקשר מלא ב-${p}%`,
  limitHit: (n, p, r) => `${n}: ${p}%` + (r ? `, מתאפסת בעוד ${r}` : ''),
  limitEta: (n, e) => `${n} תתמלא בעוד כ-${e} בקצב הזה`,
  budgetHit: (p, s, b) => `עלות השיחה ${s}, ${p}% מתקציב ${b}`,
  hudHelp: '/hud: הצג/הסתר את הפס · /hud panel · /hud open · /hud demo <דקות> · /hud width',
  bandShown: 'הפס מוצג.',
  bandHidden: 'הפס הוסתר. ‎/hud מציג אותו שוב.',
  bandOff: 'הפס כבוי בהגדרות התוסף (band: off).',
  demo: m => `המטמון יפוג בעוד ${m} דק׳; התשובה הבאה תאפס זאת.`,
  width: (c, k) => `רוחב הפס ${c} עמודות; מוצג: ${k}.`,
  noBand: 'הפס עדיין לא צויר.',
  panelOpened: 'חלונית הסוכנים נפתחה.',
  panelClosed: 'חלונית הסוכנים נסגרה.',
  panelOff: 'חלונית הסוכנים כבויה בהגדרות התוסף (panel: off).',
  tallyStarted: l => `מתחיל מדידה${l ? ' "' + l + '"' : ''}. ‎/token מציג, ‎/token stop מסיים.`,
  tallyAlready: l => `מדידה${l ? ' "' + l + '"' : ''} כבר רצה; קודם ‎/token stop.`,
  tallyNone: 'אין מדידה פעילה. התחילו עם ‎/token start [תווית].',
  tallyHead: (l, t) => `משימה${l ? ' "' + l + '"' : ''}, ${t}`,
  tallyLive: 'עדיין רצה',
  tallyNote: 'הטוקנים כוללים כל בקשה של השרשור הראשי ושל סוכני המשנה. ה-USD הוא הפרש ביומן העלות של השיחה, הערכה לפי מחירון.',
  spendHead: d => `עלות ב-${d} הימים האחרונים`,
  spendEmpty: 'עדיין לא נרשמה עלות.',
  spendTotal: 'סה״כ',
  spendTop: 'הפרויקטים היקרים',
  paneTitle: 'סוכנים',
  running: 'פועלים',
  finished: 'הסתיימו',
  empty: 'עדיין אין סוכני משנה בשיחה הזו.',
  repeat: 'הרצה',
  tokens: 'טוקנים',
  collapse: 'מקוצר',
  expand: 'מלא',
  ctx: 'הקשר',
  effort: { low: 'נמוך', medium: 'בינוני', high: 'גבוה', xhigh: 'גבוה מאוד', max: 'מרבי' },
}

const ALL: Record<Lang, Words> = { en: EN, vi: VI, ru: RU, he: HE }

/** Bộ chữ của ngôn ngữ đang chọn. */
export const words = (): Words => ALL[OPT.lang]

/** Hebrew vẽ từ phải sang trái. */
export const isRtl = (): boolean => OPT.lang === 'he'

/** Tên mức effort; mức lạ giữ nguyên như engine báo. */
export const effortName = (effort: string): string => words().effort[effort] ?? effort

const guess = (v: unknown): Lang | null => {
  if (typeof v !== 'string') return null
  const s = v.trim().toLowerCase()
  if (/^(vi|vietnam|tiếng việt)/.test(s)) return 'vi'
  if (/^(ru|russian|рус)/.test(s)) return 'ru'
  if (/^(he|iw|hebrew|עברית)/.test(s)) return 'he'
  if (/^en/.test(s)) return 'en'
  return null
}

/**
 * Ngôn ngữ khi tuỳ chọn là auto: cài đặt language của Claude Code, rồi biến locale của môi
 * trường; không đoán được thì tiếng Anh. Mọi lệnh đọc đều có thể ném (test không mock), nên
 * mỗi bước tự bắt lỗi.
 */
export async function pickLanguage($: EngineInterface): Promise<Lang> {
  if (OPT.langOption !== 'auto' && OPT.langOption !== '') return OPT.lang
  const settings = await $.settings.read().catch(() => null)
  const fromSettings = guess((settings as Record<string, unknown> | null)?.language)
  if (fromSettings) return fromSettings
  const locale =
    (await $.env.get('LC_ALL').catch(() => undefined)) ||
    (await $.env.get('LC_MESSAGES').catch(() => undefined)) ||
    (await $.env.get('LANG').catch(() => undefined))
  return guess(locale) ?? 'en'
}
