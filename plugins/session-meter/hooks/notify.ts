// Báo ra ngoài thanh. Thứ tự: app thông báo macOS dựng từ notifier/ (khi có), kênh
// $.ui.notify của Claude Code, công cụ PushNotification, cuối cùng toast.
import type { EngineInterface } from 'claude-code'

/** Tên thư mục dự án, tách theo cả / và \ cho Windows. */
export async function projectName($: EngineInterface): Promise<string> {
  const cwd = await $.session.cwd().catch(() => '')
  const parts = cwd.split(/[\\/]+/).filter(p => p.length > 0)
  return parts[parts.length - 1] ?? 'session'
}

/** Đường dẫn bản dựng của notifier/build.sh trong thư mục mod. */
const MAC_APP = 'notifier/build/Session Meter.app/Contents/MacOS/session-meter-notify'

async function viaMac($: EngineInterface, title: string, text: string, group: string): Promise<boolean> {
  const app = $.plugin.root + '/' + MAC_APP
  if (!(await $.fs.exists(app).catch(() => false))) return false
  const host = await $.env.get('CLAUDE_CODE_HOST_SESSION_ID').catch(() => undefined)
  const argv = [app, '--title', title, '--body', text, '--group', group]
  if (host && /^local_[\w-]{1,64}$/.test(host)) argv.push('--open', 'claude://code/continue?session=' + host)
  // Lần đầu macOS hỏi quyền thông báo, nên chờ lâu.
  const result = await $.process.run(argv, { timeoutMs: 60_000 }).catch(() => undefined)
  return result !== undefined && result.exitCode === 0
}

/**
 * Thông báo hệ thống. Trả về true khi đã hiện ra cho người dùng; false thì người gọi tự toast.
 * Kênh terminal_bell chỉ kêu chuông, không có chữ, nên không tính.
 */
export async function notifyOs($: EngineInterface, text: string, group: string): Promise<boolean> {
  const title = await projectName($)
  if (await viaMac($, title, text, group)) return true
  const sent = await $.ui.notify(text, { key: group, title }).catch(() => null)
  if (sent && sent.isSent === true && sent.channel !== 'terminal_bell') return true
  const pushed = await $.tool.call({ tool: 'PushNotification', message: title + ': ' + text, status: 'proactive' }).catch(() => null)
  if (!pushed || pushed.deny !== undefined || pushed.isError === true) return false
  return pushed.result.pushSent === true || pushed.result.localSent === true
}
