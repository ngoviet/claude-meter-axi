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

## Đợt rà soát (18/12/2026, chưa commit)

- Nguồn đối chiếu giá và context: bảng model nằm trong chính Claude Code (`pricing_tiers` và `context.window` của từng
  model), đọc từ `claude.exe` bản 2.1.336 bằng `grep -a`. Bảng "Current Models" của skill claude-api không có cache read của
  Sonnet 5 và không có cửa sổ của các model 4.x.
- [x] Bảng giá `price.ts`: `claude-sonnet-5` rơi vào dòng `/sonnet/` của Sonnet 4.x ($3/$15, read $0,3) trong khi bậc của
  nó là `tier_2_10` ($2/$10, read $0,2), nên chi phí subagent chạy Sonnet 5 và phần G bị ước cao hơn 50%. Thêm dòng riêng.
- [x] `price.ts`: `claude-fable-5-1` và `claude-mythos-5-1` là bậc `tier_10_50_cache_read_0_25` (read $0,25) nhưng rơi vào dòng
  chung `/fable|mythos/` (read $1): tiền đọc cache của subagent chạy hai model này bị ước gấp 4 lần. Thêm dòng riêng.
- [x] `contextOf`: bảng của Claude Code đặt cửa sổ mặc định 200K cho Opus 4.0 đến 4.6, Sonnet 4.x, Haiku 4.x và Claude 3.x
  (1M cho Opus 4.7 trở lên và họ 5; hậu tố `[1m]` đổi sang 1M). Mã cũ chỉ coi Claude 3 và Haiku 4.x là 200K, nên phần trăm
  context của subagent chạy Opus 4.5/4.6 hay Sonnet 4.x thấp hơn thật 5 lần.
- Giá Opus 4.0/4.1 ($15/$75) và Haiku 3.5 khác dòng chung của `price.ts` nhưng các model đó đã ngừng phục vụ ở nền tảng
  Anthropic (06 và 08/2026), nên chưa thêm.
- [x] `moneyTight()`: 9,995 đến 9,999 hiện "$10.00" và 99,95 đến 99,99 hiện "$100.0" (đủ chữ số của bậc dưới); nay đổi ngưỡng
  về chỗ làm tròn nhảy bậc.
- [x] `compact()`: 999 500 đến 999 999 token hiện "1000k"; nay chuyển sang "1.0M".
- [x] `/spend`: danh sách ngày lùi từng 86 400 000 ms nên ở múi giờ có giờ mùa hè (TZ=America/New_York) bỏ sót một ngày
  khi lùi qua ngày đổi giờ mùa xuân (thử: 11/03/2026 00:30 cho ra 07, 09, 10, 11 và mất 08); lùi qua ngày lùi giờ mùa thu
  với mốc 00:30 thì không lệch. Nay đếm theo lịch (`lastDays`).
- [x] `autoOpenPanel`: `void $.ui.open(...)` không bắt lỗi; khi khung do plugin khác giữ, open reject và thành lỗi chưa xử lý
  (bộ chạy test báo "a rejection nothing handled"). Thêm `.catch`.
- Nghi vấn đã loại sau khi thử: `turn.step` lặp tay không đóng luồng bên dưới khi bị ngắt giữa chừng. Test cho thấy engine
  tự đóng, nên không sửa; giữ test làm chốt chặn.
- Biết mà chưa sửa: `bold` trên `Text` bị đánh dấu deprecated (engine đọc thành `weight: 'semibold'`, hiển thị không đổi).
- Tổng 77/77 (thêm 8 test: giá Sonnet 5, giá Fable/Mythos 5.1, cửa sổ context, `compact`, `moneyTight`, `lastDays`,
  `ui.open` bị từ chối, `turn.step` bị ngắt). Chạy trên 2.1.336 (mức tối thiểu, CI ghim) và 2.1.348; `check.sh` và
  `design-kit check-mod --strict` (mã thoát 0) chạy trên 2.1.348. Chưa chạy trên Linux.
- Lỗi DST của `/spend` chỉ chứng minh bằng đoạn node với `TZ=America/New_York` và test thuần của `lastDays`; test trong
  engine không đổi được múi giờ nên không có test đầu-cuối cho nó.
- Chưa kiểm trong phiên thật: các số mới của `/spend` và khung Agents sau khi nạp lại mod. Phiên đang mở không tự nạp lại
  mã mới.

## Đợt rà soát (23/12/2026, nhánh `sua-doi-phien-va-so-lieu-engine`)

Engine làm gì, đo bằng mod dò trong phiên thật (Haiku 5.5, trên 2.1.336 và 2.1.354):

- `/clear`, `/resume`, `/branch` trong tiến trình xoá `$.state` nhưng giữ biến module, tráo sổ (`usage().startedAt` và
  `cost` đổi) và **không** phát `session.start`. `session.end` có phát (`reason` là `clear` hoặc `resume`) trước khi
  `$.state` bị xoá; lúc đó `usage()` còn trả đủ sổ cũ. `rateLimits` cũ được giữ lại, `promptCache` thì không.
- `/compact`: tiền vào sổ nhưng không hook nào của mod phát tới lượt kế hoặc `session.end`; `context.percent` vắng tới
  request sau. Hook `session.compact` của mod người dùng bị bỏ qua (`cc-plugin-sec-default` chạy trước).
- SendMessage đánh thức subagent: `agent.spawn` phát lại với `tool_use_id` mới, `agentId` cũ.
- `$.agent.list()` cho `cost.usd` cộng dồn và `contextWindowSize` của từng agent, đúng ngay khi `turn.step` xong.
  Theo tài liệu kiểu, agent của workflow không có trong danh sách. Lúc thoát (`prompt_input_exit`) lệnh này ném lỗi.
- `usage().promptCache` có hạn, tuổi thọ (`5m`/`1h`); vắng khi không có gì trong cache.
- Bộ nạp mod chỉ theo `$` qua `import` vào khai báo `function`, không vào hàm mũi tên; `tsc` không báo lỗi này, `validate` có.
- Tên tệp store là sha256 của `<tên mod>@inline`, không tính đường dẫn. **Chạy mod từ worktree là ghi vào store thật**:
  muốn thử trong phiên thật thì chép ra ngoài và đổi tên mod.

Đã sửa (mỗi lỗi có test trượt trên mã cũ):

- [x] `/resume` trong tiến trình ghi lại toàn bộ chi phí cũ của phiên đó vào hôm nay (0,5 thành 50,5).
- [x] Tiền phát sinh sau lượt cuối (`/compact`) mất khỏi `/spend`. Nay đọc sổ lần cuối ở `session.end` và mỗi 15 giây khi nghỉ.
- [x] Phiên nghỉ không thấy hạn mức phiên khác vừa ghi, dù README nói có.
- [x] Câu trả lời sổ về muộn đè số hạn mức cũ lên thanh và lên store chung. Số engine thấy lần trước nay ở biến module, vì
  sau `/clear` engine vẫn giữ số cũ.
- [x] Sau `/compact` thanh giữ phần trăm context cũ; nay hiện `–`.
- [x] Đếm ngược cache theo hạn và tuổi thọ engine báo. Bỏ tuỳ chọn `cacheTtl` và `subagentCacheTtl`; cấu hình cũ còn
  khoá này không gây lỗi (đã thử trong phiên thật).
- [x] Giá Opus 5.6 rơi vào dòng $5/$25, cache read của Sonnet 5.6 gấp đôi. Bản 5.x mới hơn nay lấy giá của bản gần nhất.
- [x] Subagent: chi phí và cửa sổ context lấy của engine, bảng giá chỉ còn cho agent engine không liệt kê; agent được đánh
  thức giữ số đã cộng và dòng dưới lệnh gọi đầu.
- [x] `/spend` làm tròn 4 chữ số ở mỗi lần ghi nên khoản nhỏ mất hẳn; nay 6 chữ số.
- [x] Màu của status line mất ở chỗ xuống dòng. `tools/check.sh` nay xét cả mã thoát của `claude plugin test`.
- Tối ưu: không có agent chạy thì nhịp mỗi giây không đọc danh sách agent; cache đã hết hạn thì thôi đếm; `/spend` đọc các ngày
  song song.

Kiểm: 99/99 trên 2.1.336 và 2.1.354, `check.sh` đạt, `design-kit check-mod --strict` 0 lỗi cứng. Phiên thật có lượt, `/compact`,
`/clear`, subagent, `/resume`: `/spend` ghi 0,022297, tổng hai sổ của engine là 0,022298. Một agent độc lập soát lại và
tìm ra lỗi hạn mức sau `/clear` cùng ba test yếu; đã sửa, rồi thử đột biến để chắc test bắt được.

Phát hành là phiên bản 1.1.0 (chủ duyệt 23/12): tăng số giữa vì bỏ hai tuỳ chọn. Vẫn chưa có `release.yml`, nên không có tag
hay GitHub release.

Biết mà chưa sửa: subagent đang chạy lúc `/clear` không còn hàng trong khung, nên phần của nó trên thanh là ước tính.

## Lệnh

- Kiểm: `bash tools/check.sh`.
