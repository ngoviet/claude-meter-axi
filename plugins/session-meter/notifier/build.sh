#!/bin/bash
# Dựng app thông báo macOS cho session-meter (chỉ chạy trên macOS có Xcode Command Line Tools).
# Kết quả: notifier/build/Session Meter.app, mod tự dùng khi thấy tệp này.
#   bash plugins/session-meter/notifier/build.sh
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
app="$here/build/Session Meter.app"
rm -rf "$app"
mkdir -p "$app/Contents/MacOS"
cp "$here/Info.plist" "$app/Contents/Info.plist"
swiftc -O -o "$app/Contents/MacOS/session-meter-notify" "$here/main.swift" -framework AppKit -framework UserNotifications
# Ký ad-hoc để macOS cho xin quyền thông báo.
codesign --force --sign - "$app"
echo "built: $app"
