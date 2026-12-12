# Tiến độ viết lại (bắt đầu 28/11/2026)

Repo này viết lại từ đầu hai mod của `ngoviet/claude-kit-axi` (session-band, agents-panel) thành một mod.
Đọc tệp này đầu tiên khi mở phiên mới.

## Chủ đã chốt (28/11/2026, trang Folio `claude-kit-axi/.folio/thiet-ke-lai-repo-moi.html`)

- Repo `ngoviet/claude-meter-axi`, public, MIT chỉ tên chủ. README có một dòng ghi ý tưởng ban đầu từ johnnyvizz/claude-kit.
- Gộp thành **một mod**. Tên mod là `session-meter`: engine cấm tên mod bắt đầu bằng `claude-` (validate báo "reserved"), nên tên repo và tên mod khác nhau.
- Có: hình động mới cho khung Agents (đồng hồ mức ba cột, không phải con cua), G (phần chi phí do subagent trên thanh), tiếng Nga và Hebrew, notifier Swift cho macOS **viết mới**.
- Lệnh: `/token`, `/spend` giữ tên; `/session_data` và `/agents-info` gộp thành `/hud`.
- Chuyển dữ liệu cũ (lịch sử /spend, số hạn mức) sang mod mới một lần, có sao lưu.
- Viết theo đặc tả hành vi, không chép tệp. Không mang `upstream/` sang.

## Cổng: phải hỏi chủ trước

- Đổi `~/.claude/settings.json` (gỡ hai mod cũ, nạp mod mới cùng lúc; không chạy song song).
- Archive repo claude-kit-axi.

## Đã xong

- [x] Khung repo, README mẫu readme-axi.
- [x] Mod `plugins/session-meter`: sổ số liệu, thanh, cache, hạn mức (A), /token (B), /spend (C), cảnh báo (D), thông báo (E), khung Agents, dòng dưới Agent (F), phần subagent (G), /hud, 4 ngôn ngữ.
- [x] `claude plugin validate` qua, tsc sạch, `hooks/meter.test.tsx` 25/25.

- [x] Test khung Agents, dòng F, G (`hooks/agents.test.tsx`): tổng 36/36.
- [x] Notifier Swift viết mới (`plugins/session-meter/notifier/`). **Chưa dựng thử trên Mac** (PC1 là Windows).
- [x] `tools/migrate_store.py`: đã thử trên bản sao store trong scratchpad (12 ngày + 2 khoá lim chép đúng, ngày trùng được cộng, có .bak).
- [x] `design-kit check-mod --strict --pane-id session-meter-agents`: 0 lỗi cứng. Lỗi mềm giữ có lý do: màu `warning` của theme sáng trên desktop 4,46:1 (màu của chính theme); dòng dưới Agent bị cắt ở 40 cột (truncate có chủ ý).
- [x] README song ngữ (`readme_axi.py check` đạt), LICENSE, marketplace.json, CI (ci.yml, readme.yml).

## Đợt sửa sau review (28/11)

- [x] Chi phí /spend: phần tăng tính trong `update`, và cộng vào `unsaved` sau khi đã có số (lỗi `x += await f()` làm mất tiền khi hook chạy chồng; test "overlapping steps" bắt được). Phiên mở lại lấy chi phí đã có làm mốc (`primeMeter`).
- [x] Hook bọc `quietly`: lỗi của sổ số liệu không làm hỏng lượt hay lệnh gọi agent. Validate vẫn in dòng thông tin "gating hook without .catch: agent.spawn" (dòng ❯, không phải lỗi): `next(e)` của engine để lỗi đi tiếp có chủ ý.
- [x] `migrate_store.py`: ghi khoá `migrated:session-band`, chạy lại thì từ chối (đã thử: lần 2 không cộng thêm).
- [x] Test thêm: tốc độ, session.measure, mốc chi phí khi mở lại, cộng chồng, tuỳ chọn limits/alerts/agentShare/cacheTtl 5m/countdown seconds, bảng giá (Haiku dài, ghi cache 1h). Tổng 48/48.
- [x] Phát hiện `rows` của check-mod: do hook giả engine trong `agents.test.tsx` vẽ "engine row" cho cả thanh; đã giới hạn cho ToolUse, nay `rows` ok.
- [x] Đổi tên còn sót: app thông báo `Session Meter.app`, `session-meter-notify`, nhóm thông báo `session-meter-*`.
- [x] Quét dòng trùng nguyên văn với `claude-kit-axi/upstream`: 40/1256 dòng (≥30 ký tự), toàn là câu chữ bắt buộc của API (import, tên sự kiện, đầu plist, lệnh UserNotifications); không còn đoạn logic chép lại.

## Còn lại

- [x] Repo https://github.com/ngoviet/claude-meter-axi (public), PR https://github.com/ngoviet/claude-meter-axi/pull/1, CI xanh 28/11 (check 48/48, check-mod 358 bản vẽ 0 lỗi cứng, readme).
- [x] 28/11 16:25: chủ duyệt merge, chuyển mod, archive để sau. Đã đổi `~/.claude/settings.json` (sao lưu `settings.json.bak-session-meter-20261128-162539`): `CLAUDE_CODE_PLUGIN_DIRS` chỉ còn `D:/code/claude-meter-axi/plugins/session-meter`, `pluginConfigs.session-meter` = vi, 1h, minutes; bỏ khoá của hai mod cũ. `claude plugin list` báo `session-meter@inline ✔ loaded`.
- [x] 28/11 17:20: PR #1 qua no-mistakes (review 0 phát hiện, test đạt, CI xanh) rồi merge vào main (`b99bfe2`). CI trên main xanh.
- [x] 28/11 18:20: `migrate_store.py --write` đã chạy: 12 ngày /spend (17–28/11; ngày 28 được cộng) và `lim:five_hour` sang `session-meter_inline-87de88d43a22.json`, sao lưu `.bak-20261128182045`, có khoá `migrated:session-band`. Các phiên mở trước 16:25 vẫn chạy mod cũ và ghi tiếp vào tệp session-band; phần chi phí ghi sau 18:20 ở đó không được chuyển (script từ chối chạy lại).
- [ ] Việc cũ (giữ để tra): đổi settings.json (gỡ `session-band` + `agents-panel`, nạp `session-meter`, chuyển `pluginConfigs`: language vi, cacheTtl 1h, countdown minutes); chạy `migrate_store.py --write` sau khi mod mới đã tạo tệp store, chạy một lượt rồi đọc lại tệp store xem khoá đã chuyển còn không; archive repo cũ.
- [x] 28/11 21:10: README của `ngoviet/claude-kit-axi` có dòng báo đã chuyển sang repo này (`d888096`), repo cũ đã archive (chỉ đọc, bỏ archive được). Thư mục `D:\code\claude-kit-axi` vẫn giữ: phiên mở trước 16:25 còn nạp mod cũ từ đó.
- [x] Mod chạy trong phiên thật: store `session-meter_inline-*.json` được tạo và ghi tiếp sau khi chuyển dữ liệu.
- [ ] Chưa kiểm: dựng notifier trên Mac.

## Đợt rà soát (13/12/2026, nhánh `sua-so-chi-phi`)

- [x] `/spend` tách một dự án thành nhiều tên: store thật có hàng trăm "dự án" chỉ sau vài tuần (thư mục con do `cd`,
  worktree, mã ULID của no-mistakes) vì lấy tên từ cwd. Nay hỏi kho git của gốc phiên (`$.vcs.detect`), ngoài kho thì gốc phiên. Lịch sử cũ giữ nguyên.
- [x] `saveSpend` mất tiền khi ghi hỏng hoặc hai phiên ghi chen: nay ghi có điều kiện theo phiên bản khoá, hỏng thì giữ lại.
- [x] Đầu lượt nhận bản đọc sổ cũ làm /spend tính hai lần; cảnh báo bị lặp khi hook chạy chồng.
- [x] `tools/check.sh` thoát 1 trên mã sạch vì chọn thư mục kiểu đã rỗng.
- Đã tái hiện từng lỗi bằng test trước khi sửa (7 test trượt trên mã cũ). Tổng 69/69, chạy trên 2.1.336, 2.1.339 và 2.1.345.
- Phát hành là phiên bản 1.0.1 (chủ duyệt 13/12). Repo chưa có `release.yml` nên không có tag hay GitHub release.
- Test giả `vcs.detect` phải dùng đường dẫn kiểu `/code/...`: đường dẫn `D:\...` không tuyệt đối trên Linux nên CI trượt.
- Ghi theo phiên bản khoá cần Claude Code mới hơn 2.1.332 (CI trượt 10 test ở bản đó, và bản đó sẽ ghi đè tổng ngày).
  Mức tối thiểu nay là 2.1.336, bản thấp nhất đã chạy 68/68; CI ghim bản này. 2.1.333–335 chưa thử. Trên 2.1.332 chốt chặn trong `saveSpend` chưa được chạy thử.
- [ ] Chưa kiểm trong phiên thật: ghi vào store thật bằng mã mới, và `$.vcs.detect` trả gì trong worktree tạm của
  no-mistakes. Sau khi merge: chạy một lượt rồi đọc store, khoá `day:` hôm nay phải tăng dưới tên kho.
- Biết mà chưa sửa: phiên trong worktree của kho trần lấy tên theo remote, phiên thường theo tên thư mục; repo có hai
  tên khác nhau (vd `Voku_Command_Center` và `voku-command-center`) hiện thành hai dòng. Tổng tiền không sai.
- Khung Agents vẽ ở engine thử: 2 ms (10 agent), 23 ms (200 agent, mức tối đa); không cần tối ưu.

## Lệnh

- Kiểm: `bash tools/check.sh`.
