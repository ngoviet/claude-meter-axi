// Báo ra ngoài thanh. Thứ tự: app thông báo macOS dựng từ notifier/ (khi có), kênh
// $.ui.notify của Claude Code, công cụ PushNotification, cuối cùng toast.
import type { EngineInterface } from 'claude-code'

/** Đoạn cuối của đường dẫn, tách theo cả / và \ cho Windows. */
const lastPart = (path: string): string | undefined => path.split(/[\\/]+/).filter(p => p.length > 0).pop()

/** Tên thư mục do máy đặt: kho trần (x.git) hay mã ULID của bản làm việc tạm. */
const MACHINE_NAME = /\.git$|^[0-9A-HJKMNP-TV-Z]{26}$/
const bare = (path: string): string => path.replace(/\.git$/, '')

/**
 * Tên dự án cho /spend và tiêu đề thông báo: thư mục của kho git chứa gốc phiên (worktree tính
 * về kho chính), ngoài kho thì chính gốc phiên. Hỏi theo gốc phiên chứ không theo cwd: lệnh cd
 * trong shell dời cwd, nên một dự án bị tách thành nhiều tên hoặc tính nhầm sang dự án khác.
 */
export async function projectName($: EngineInterface): Promise<string> {
  const root = await $.session.root().catch(() => '')
  const copy = root === '' ? null : await $.vcs.detect({ path: root }).catch(() => null)
  let name = lastPart(copy ? (copy.mainRoot ?? copy.root) : root)
  if (copy && name !== undefined && MACHINE_NAME.test(name)) name = lastPart(bare(copy.remote ?? '')) ?? bare(name)
  name ||= lastPart(root) ?? lastPart(await $.session.cwd().catch(() => ''))
  return name ?? 'session'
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
