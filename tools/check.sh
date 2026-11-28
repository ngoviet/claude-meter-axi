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
out="$(claude plugin test "$mod" 2>&1)"
printf '%s\n' "$out" | grep -E "^ *[0-9]+ (pass|fail)|^\(fail\)|error" || true
printf '%s\n' "$out" | grep -qE "^ *0 fail" || bad=1

# tsc cần tệp kiểu của engine; engine chỉ đặt chúng khi nạp mod hoặc nạp skill plugin-authoring,
# nên lấy bản mới nhất trong thư mục tạm của Claude. Trên CI không có thì bỏ qua.
say "tsc"
base="${TEMP:-${TMPDIR:-/tmp}}/claude/bundled-skills"
types="$(ls -d "$base"/*/*/plugin-authoring/types 2>/dev/null | sort -V | tail -1)"
winpath() { if command -v cygpath >/dev/null; then cygpath -m "$1"; else printf '%s' "$1"; fi; }
if [ -z "$types" ]; then
  echo "bỏ qua: chưa có tệp kiểu của engine"
else
  cfg="$(mktemp -d)/tsconfig.json"
  cat >"$cfg" <<JSON
{ "compilerOptions": { "target": "es2023", "lib": ["es2023"], "types": [], "module": "esnext", "moduleResolution": "bundler", "strict": true, "noUncheckedIndexedAccess": true, "noEmit": true, "skipLibCheck": true, "jsx": "react", "jsxFactory": "h", "jsxFragmentFactory": "Fragment" },
  "include": ["$(winpath "$types")/*.d.ts", "$(winpath "$root/$mod/hooks")", "$(winpath "$root/$mod/types")"] }
JSON
  if npx -y -p typescript@6.0.3 tsc -p "$(winpath "$cfg")"; then echo "sạch"; else bad=1; fi
fi

printf '\n== %s\n' "$([ $bad -eq 0 ] && echo 'mọi bước qua' || echo 'có bước hỏng')"
exit $bad
