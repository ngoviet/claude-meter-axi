// Thông báo macOS cho session-meter: hiện dưới tên "Session Meter", bấm vào thì mở lại phiên
// Claude Code trong desktop app (khi có --open).
//
//   session-meter-notify --title <dự án> --body <nội dung> [--group <nhóm>] [--open <url>]
//
// Thông báo cùng --group thay cho nhau, nên nhắc cache mới không chồng lên nhắc cũ.
// Mã thoát 0: đã giao cho Trung tâm thông báo; 1: bị từ chối quyền hoặc lỗi; 2: sai đối số.
import AppKit
import UserNotifications

struct Args {
    var title = ""
    var body = ""
    var group = "session-meter"
    var open: URL?
}

func parse(_ argv: [String]) -> Args? {
    var a = Args()
    var i = 1
    while i < argv.count {
        let flag = argv[i]
        guard i + 1 < argv.count else { return nil }
        let value = argv[i + 1]
        switch flag {
        case "--title": a.title = value
        case "--body": a.body = value
        case "--group": a.group = value
        case "--open": a.open = URL(string: value)
        default: return nil
        }
        i += 2
    }
    return a.body.isEmpty ? nil : a
}

final class Relay: NSObject, UNUserNotificationCenterDelegate {
    // Mở lại phiên khi người dùng bấm vào thông báo (macOS khởi động lại app để giao lần bấm).
    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse, withCompletionHandler done: @escaping () -> Void) {
        if let link = response.notification.request.content.userInfo["open"] as? String, let url = URL(string: link) {
            NSWorkspace.shared.open(url)
        }
        done()
        exit(0)
    }

    // App đang chạy vẫn hiện thông báo thay vì nuốt nó.
    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification, withCompletionHandler done: @escaping (UNNotificationPresentationOptions) -> Void) {
        done([.banner, .sound])
    }
}

let relay = Relay()
let center = UNUserNotificationCenter.current()
center.delegate = relay

let argv = CommandLine.arguments
if argv.count <= 1 {
    // Mở do bấm thông báo: chờ delegate nhận lần bấm rồi tự thoát.
    DispatchQueue.main.asyncAfter(deadline: .now() + 10) { exit(0) }
    RunLoop.main.run()
}

guard let args = parse(argv) else {
    FileHandle.standardError.write("usage: session-meter-notify --title <t> --body <b> [--group <g>] [--open <url>]\n".data(using: .utf8)!)
    exit(2)
}

center.requestAuthorization(options: [.alert, .sound]) { granted, _ in
    guard granted else { exit(1) }
    let content = UNMutableNotificationContent()
    content.title = args.title
    content.body = args.body
    content.threadIdentifier = args.group
    content.sound = .default
    if let url = args.open { content.userInfo = ["open": url.absoluteString] }
    let request = UNNotificationRequest(identifier: args.group, content: content, trigger: nil)
    center.add(request) { error in exit(error == nil ? 0 : 1) }
}
RunLoop.main.run()
