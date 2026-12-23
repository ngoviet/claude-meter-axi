#!/bin/bash
# Một lệnh kiểm cả repo: claude plugin validate, claude plugin test, rồi tsc cho mod.
# Mã thoát 0 khi mọi bước qua, 1 khi có bước hỏng.   bash tools/check.sh
set -uo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"
mod="plugins/session-meter"
bad=0
say() { printf '\n== %s\n' "$1"; }

say "validate"
out="$(claude plugin validate "$mod" 2>&1)"; code=$?
printf '%s\n' "$out" | grep -E "✔|✘|warning|error TS" || true
[ $code -eq 0 ] || bad=1
printf '%s\n' "$out" | grep -q "error TS" && bad=1

say "test"
out="$(claude plugin test "$mod" 2>&1)"; code=$?
printf '%s\n' "$out" | grep -E "^ *[0-9]+ (pass|fail)|^\(fail\)|error" || true
# Mã thoát bắt cả lỗi ngoài test (tệp không nạp được, reject không ai bắt).
[ $code -eq 0 ] || bad=1
printf '%s\n' "$out" | grep -qE "^ *0 fail" || bad=1

# tsc cần tệp kiểu của engine. Engine ghi chúng vào thư mục mod khi nạp mod, nên dùng bộ đó
# trước. Không có thì lấy bản mới nhất còn tệp trong thư mục tạm của Claude (dọn tạm để lại thư
# mục rỗng). Trên CI không có cả hai thì bỏ qua.
say "tsc"
own="$mod/.claude-plugin/types"
base="${TEMP:-${TMPDIR:-/tmp}}/claude/bundled-skills"
types="$(ls "$base"/*/*/plugin-authoring/types/*.d.ts 2>/dev/null | sort -V | tail -1)"
types="${types%/*}"
winpath() { if command -v cygpath >/dev/null; then cygpath -m "$1"; else printf '%s' "$1"; fi; }
cfg=""
if [ -f "$own/claude-code/index.d.ts" ]; then
  cfg="$root/$own/tsconfig.json"
elif [ -n "$types" ]; then
  cfg="$(mktemp -d)/tsconfig.json"
  cat >"$cfg" <<JSON
{ "compilerOptions": { "target": "es2023", "lib": ["es2023"], "types": [], "module": "esnext", "moduleResolution": "bundler", "strict": true, "noUncheckedIndexedAccess": true, "noEmit": true, "skipLibCheck": true, "jsx": "react", "jsxFactory": "h", "jsxFragmentFactory": "Fragment" },
  "include": ["$(winpath "$types")/*.d.ts", "$(winpath "$root/$mod/hooks")", "$(winpath "$root/$mod/types")"] }
JSON
fi
if [ -z "$cfg" ]; then
  echo "bỏ qua: chưa có tệp kiểu của engine"
elif npx -y -p typescript@6.0.3 tsc -p "$(winpath "$cfg")"; then echo "sạch"; else bad=1
fi

printf '\n== %s\n' "$([ $bad -eq 0 ] && echo 'mọi bước qua' || echo 'có bước hỏng')"
exit $bad
