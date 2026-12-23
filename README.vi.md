# claude-meter-axi

<!-- readme-axi type=tool -->

[![CI](https://github.com/ngoviet/claude-meter-axi/actions/workflows/ci.yml/badge.svg)](https://github.com/ngoviet/claude-meter-axi/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

[English](README.md) · **Tiếng Việt**

**session-meter** là một mod Claude Code cho biết phiên làm việc tốn bao nhiêu ngay trong lúc làm, chạy cả trong
terminal lẫn desktop app. Thanh phía trên ô nhập hiện lượt, tốc độ trả lời, chi phí của lượt và của phiên, đếm
ngược tới lúc cache prompt hết hạn, hạn mức gói kèm dự báo, phần chi phí do subagent và độ đầy context. Khung Agents
liệt kê từng subagent, và một dòng ngắn dưới mỗi lệnh gọi Agent cho biết subagent đó tốn bao nhiêu. `/token` đo một
tác vụ, `/spend` cho chi phí theo ngày và theo dự án.

Ý tưởng ban đầu từ [johnnyvizz/claude-kit](https://github.com/johnnyvizz/claude-kit). Repo này viết lại từ đầu: một
mod thay cho hai, một sổ số liệu cho mọi con số, và hình vẽ mới.

## Mục lục

- [Tính năng](#tính-năng)
- [Yêu cầu](#yêu-cầu)
- [Cài đặt](#cài-đặt)
- [Cách dùng](#cách-dùng)
- [Lệnh](#lệnh)
- [Tuỳ chọn](#tuỳ-chọn)
- [Cách hoạt động](#cách-hoạt-động)
- [Cấu trúc dự án](#cấu-trúc-dự-án)
- [Phát triển](#phát-triển)
- [Ủng hộ dự án](#ủng-hộ-dự-án)
- [Giấy phép](#giấy-phép)

## Tính năng

- **Thanh trên ô nhập:** số lượt, tốc độ trả lời (tok/s), chi phí của lượt và của phiên, và đếm ngược cache prompt
  chuyển vàng rồi đỏ trước khi cache hết hạn. Thanh hiện thêm hạn mức gói 5 giờ và tuần, kèm dự báo `⚠2h20` khi tốc
  độ hiện tại làm đầy cửa sổ trước giờ đặt lại. Thanh cũng hiện phần chi phí do subagent và độ đầy context. Cửa sổ
  hẹp thì thanh bỏ bớt mục ít quan trọng nhất thay vì xuống dòng.
- **Nhắc:** thông báo hệ thống trước khi cache hết hạn. Mỗi ngưỡng báo một lần: context 70% và 85%, hạn mức 80% và
  95%, và ngân sách phiên do anh đặt.
- **Khung Agents:** subagent đang chạy và đã xong, kèm model, effort, context, token, chi phí và thời gian.
  Một đồng hồ mức nhỏ nhảy trong lúc agent làm việc. Khung tự mở khi subagent đầu tiên của phiên chạy.
- **Dòng dưới mỗi lệnh gọi Agent:** model · token · chi phí · thời gian của subagent đó.
- **`/token`** và **`/spend`**: đo một tác vụ, và xem chi phí theo ngày và dự án qua nhiều phiên.
- Màu theo theme sáng hay tối của Claude Code. Ngôn ngữ: Anh, Việt, Nga và Hebrew (viết từ phải sang trái).

## Yêu cầu

- Claude Code 2.1.336 trở lên, trong terminal hoặc desktop app.
- Không nạp session-meter cùng `session-band` hay `agents-panel` (của claude-kit hoặc claude-kit-axi): thanh và
  khung sẽ bị vẽ hai lần.

## Cài đặt

Gõ ở ô nhập của một phiên Claude Code trong terminal:

```text
/plugin install session-meter --marketplace ngoviet/claude-meter-axi
```

Trả lời `y` để thêm marketplace, rồi chọn phạm vi. Mod nạp ở phiên kế tiếp.

Muốn chạy bản clone thì trỏ Claude Code tới thư mục trong `~/.claude/settings.json`:

```json
{ "env": { "CLAUDE_CODE_PLUGIN_DIRS": "/path/to/claude-meter-axi/plugins/session-meter" } }
```

Trên macOS có thể dựng app thông báo một lần, để lời nhắc hiện dưới tên của mod và bấm vào là mở lại phiên:
`bash plugins/session-meter/notifier/build.sh`. Không dựng thì mod dùng thông báo của chính Claude Code. App thông
báo này chưa được dựng hay chạy thử trên Mac; gặp lỗi thì báo trong issue.

Chuyển từ session-band: mở một phiên có nạp session-meter, rồi chạy `py -3.12 tools/migrate_store.py` để xem trước
và thêm `--write` để chép lịch sử `/spend` cùng số hạn mức. Script sao lưu tệp đích trước khi ghi.

## Cách dùng

Thanh hiện sau câu trả lời đầu tiên của phiên. Bấm `×` để ẩn, gõ `/hud` để hiện lại. Khung Agents tự mở khi
subagent đầu tiên chạy. Đóng như mọi khung khác, mở lại bằng `/hud open`. `/clear` và `/resume` làm số liệu tính lại
từ đầu vì Claude Code chuyển sang phiên khác: thanh hiện lại sau câu trả lời kế tiếp, và `/spend` chỉ cộng tiền mới.

## Lệnh

| Lệnh | Việc |
| --- | --- |
| `/hud` | Hiện hoặc ẩn thanh. |
| `/hud panel` · `/hud open` | Bật/tắt khung Agents · mở hoặc đưa khung lên trước. |
| `/hud demo <phút>` | Giả cache hết hạn sau số phút đó, để xem trước lời nhắc. |
| `/hud width` | In bề rộng thanh và các mục còn vừa. |
| `/token start [nhãn]` · `/token` · `/token stop` | Đo một tác vụ: calls · input · cache_write · cache_read · output, và USD. |
| `/spend [ngày]` | Chi phí theo ngày và 5 dự án tốn nhất (mặc định 7 ngày). |

## Tuỳ chọn

Đặt trong `/plugin` hoặc ở `pluginConfigs` trong `~/.claude/settings.json`.

| Tuỳ chọn | Giá trị | Mặc định |
| --- | --- | --- |
| `language` | auto, en, vi, ru, he | auto |
| `band` | on, off | on |
| `panel` | auto, manual, off | auto |
| `rowCost` | on, off | on |
| `countdown` | minutes, seconds | minutes |
| `limits` | on, off | on |
| `agentShare` | on, off | on |
| `alerts` | on, off | on |
| `budgetUsd` | một số, hoặc để trống | trống |
| `utcOffset` | auto, hoặc số giờ như 7 | auto |
| `statusWrap` | on, off | on |

## Cách hoạt động

- **Sổ số liệu:** mọi hook ghi vào một sổ chung: lượt, tốc độ, chi phí, context, hạn mức gói và subagent. Thanh,
  khung và các lệnh chỉ đọc sổ. Giá trị chỉ được ghi khi đổi, nên lúc nghỉ thanh vẽ lại khoảng mỗi phút một lần.
- **Chi phí:** chi phí của lượt, của phiên và của từng subagent lấy từ sổ chi phí của chính Claude Code. Subagent mà
  engine không liệt kê, như agent do workflow mở, thì ước tính theo số token và giá niêm yết. Khi không có gì chạy, mod
  đọc lại sổ mỗi 15 giây và một lần cuối lúc phiên kết thúc, nên tiền phát sinh ngoài lượt, như `/compact`, cũng vào
  `/spend`.
- **Context sau `/compact`:** thanh hiện `–` tới câu trả lời kế tiếp, vì Claude Code chưa có số mới.
- **Dự án trong `/spend`:** dự án là kho git chứa thư mục phiên được mở, nên worktree và thư mục con của nó đều tính
  về đó, và lệnh `cd` trong shell không dời gì. Ngoài kho git thì là chính thư mục đó. Lịch sử dùng chung cho mọi phiên, và mỗi phiên cộng thêm mà không đè
  mất phần phiên khác vừa ghi.
- **Xuống dòng cho status line:** lệnh `statusLine` không được báo terminal rộng bao nhiêu nên dòng của nó bị cắt ở
  mép. Khi dòng dài hơn bề ngang, mod ngắt nó ở ` | ` hoặc ` · ` thành nhiều dòng, nhiều nhất bằng số dòng chân trang
  cho phép. Dòng vừa, hoặc không có dấu phân cách, giữ nguyên.
- **Đếm ngược cache:** Claude Code báo lúc cache hết hạn và cache sống 5 phút hay 1 giờ. Hạn tính từ lúc request cuối
  của luồng chính bắt đầu, không phải lúc nó xong. Không có gì trong cache thì không đếm.
- **Hạn mức gói:** Claude Code chỉ đổi số hạn mức của một phiên khi phiên đó nhận phản hồi. Mod giữ số đọc mới nhất
  của mọi phiên trong store, nên phiên đang nghỉ vẫn hiện số phiên khác vừa thấy. Số chỉ tụt khi máy chủ báo đã đặt
  lại.

## Cấu trúc dự án

| Đường dẫn | Nội dung |
| --- | --- |
| `plugins/session-meter/hooks/` | Mod: `register.tsx` nối hook; mỗi phần một tệp (sổ số liệu, thanh, khung, hạn mức…). |
| `plugins/session-meter/types/` | Hợp đồng kiểu của state. |
| `plugins/session-meter/notifier/` | App thông báo macOS tuỳ chọn (Swift). |
| `tools/check.sh` | Validate, test và kiểm kiểu bằng một lệnh. |
| `tools/migrate_store.py` | Chép dữ liệu từ session-band một lần. |

## Phát triển

```bash
bash tools/check.sh
```

Script chạy `claude plugin validate`, `claude plugin test` (99 test) và `tsc`. `tsc` cần tệp kiểu của engine, do
Claude Code ghi vào thư mục mod khi nạp mod; không có thì bước này được bỏ qua, như trên CI. CI chạy hai bước còn
lại, thêm `design-kit check-mod --strict` để kiểm tương phản, tràn dòng và cỡ chữ trên terminal và desktop.

<!-- support:start -->
## Ủng hộ dự án

<p align="center">
  <img src="https://raw.githubusercontent.com/ngoviet/.github/main/assets/support/banner-v2.svg" width="560" alt="Built and maintained by one person in Việt Nam">
</p>

<p align="center">Một người Việt tự xây dựng và duy trì, miễn phí và mã nguồn mở. Sự ủng hộ của bạn giúp hỗ trợ thêm thiết bị, sửa lỗi nhanh hơn và ra bản mới đều đặn.</p>

<p align="center">
  <a href="https://buymeacoffee.com/ngoviet"><img src="https://raw.githubusercontent.com/ngoviet/.github/main/assets/support/btn-coffee.svg" height="56" alt="Buy me a coffee"></a>
  &nbsp;
  <a href="https://github.com/sponsors/ngoviet"><img src="https://raw.githubusercontent.com/ngoviet/.github/main/assets/support/btn-sponsors.svg" height="56" alt="GitHub Sponsors"></a>
</p>

<p align="center">
  <img src="https://raw.githubusercontent.com/ngoviet/.github/main/assets/support/vietqr-card.svg" width="300" alt="VietQR — MB Bank — NGO DUC VIET — 911051212">
  &nbsp;
  <img src="https://raw.githubusercontent.com/ngoviet/.github/main/assets/support/crypto-card.svg" width="300" alt="Crypto — BNB Smart Chain (BEP20) — 0xcbf0402b232cb24b4d998f09a4884f87b5f74750">
</p>

<p align="center"><b>Ví tiền mã hoá, chỉ gửi qua mạng BNB Smart Chain (BEP20):</b><br><code>0xcbf0402b232cb24b4d998f09a4884f87b5f74750</code></p>

<p align="center">🇻🇳 VietQR: quét bằng app ngân hàng bất kỳ, nội dung <code>Ung ho claude-meter-axi</code>. Cảm ơn bạn đã giúp dự án tiếp tục phát triển!</p>
<!-- support:end -->

## Giấy phép

[MIT](LICENSE) © Ngô Đức Việt
