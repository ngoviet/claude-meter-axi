# claude-meter-axi

<!-- readme-axi type=tool -->

[![CI](https://github.com/ngoviet/claude-meter-axi/actions/workflows/ci.yml/badge.svg)](https://github.com/ngoviet/claude-meter-axi/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

**English** · [Tiếng Việt](README.vi.md)

**session-meter** is one Claude Code mod that shows what a session costs while you work, in the terminal and the
desktop app. A band above the prompt shows the turn, output speed, the cost of the turn and the session, a countdown
to when the prompt cache expires, plan limits with a forecast, the share spent by subagents, and context fill. A live
Agents panel lists every subagent, and a short line under each Agent call shows what that subagent cost. `/token`
measures one task, and `/spend` shows cost per day and per project.

The original idea comes from [johnnyvizz/claude-kit](https://github.com/johnnyvizz/claude-kit). This repository is a
new implementation: one mod instead of two, one ledger for every figure, and new drawings.

## Contents

- [Features](#features)
- [Requirements](#requirements)
- [Installation](#installation)
- [Usage](#usage)
- [Commands](#commands)
- [Options](#options)
- [How it works](#how-it-works)
- [Project layout](#project-layout)
- [Development](#development)
- [Support the project](#support-the-project)
- [License](#license)

## Features

- **Band above the prompt:** the turn number, output speed (tok/s), the cost of the turn and of the session, and a
  prompt cache countdown that turns amber, then red, before the cache expires. The band also shows the 5-hour and
  weekly plan limits with a `⚠2h20` forecast when the current pace fills a window before it resets. It shows the
  share of the cost spent by subagents and the context fill. On a narrow window the band drops the least important
  pieces instead of wrapping onto a second line.
- **Reminders:** a system notification before the cache expires. One alert per threshold: context at 70% and 85%,
  a plan limit at 80% and 95%, and a session budget you set.
- **Agents panel:** running and finished subagents with model, effort, context, tokens, cost and time.
  A small level meter moves while an agent works. The panel opens by itself for the first subagent of a session.
- **Line under each Agent call:** model · tokens · cost · time of that subagent.
- **`/token`** and **`/spend`**: measure one task, and see the cost per day and per project across sessions.
- Colors follow your Claude Code theme, light or dark. Languages: English, Vietnamese, Russian and Hebrew (right to
  left).

## Requirements

- Claude Code 2.1.336 or later, in a terminal or the desktop app.
- Do not load session-meter together with `session-band` or `agents-panel` (from claude-kit or claude-kit-axi):
  the band and the panel would be drawn twice.

## Installation

Type this at the prompt of a Claude Code session in a terminal:

```text
/plugin install session-meter --marketplace ngoviet/claude-meter-axi
```

Answer `y` to add the marketplace, then pick a scope. The mod loads in the next session.

To run a clone instead, point Claude Code at the folder in `~/.claude/settings.json`:

```json
{ "env": { "CLAUDE_CODE_PLUGIN_DIRS": "/path/to/claude-meter-axi/plugins/session-meter" } }
```

On macOS you can build the notification app once, so reminders show under the mod's own name and open the session
when clicked: `bash plugins/session-meter/notifier/build.sh`. Without it, the mod uses Claude Code's own
notifications. The notification app has not yet been built or run on a Mac; report problems in an issue.

Moving from session-band: open one session with session-meter loaded, then run
`py -3.12 tools/migrate_store.py` to preview and `--write` to copy the `/spend` history and the plan limit
readings. The script backs up the target file first.

## Usage

The band appears after the first answer of a session. Click `×` to hide it, and type `/hud` to bring it back. The
Agents panel opens when the first subagent starts. Close it like any pane, and bring it back with `/hud open`.
`/clear` and `/resume` start the figures over, because Claude Code then moves to another session: the band comes back
after the next answer, and only new cost is counted in `/spend`.

## Commands

| Command | What it does |
| --- | --- |
| `/hud` | Show or hide the band. |
| `/hud panel` · `/hud open` | Toggle the Agents panel · open it or bring it to the front. |
| `/hud demo <minutes>` | Pretend the cache expires in that many minutes, to preview the reminder. |
| `/hud width` | Print the band width and which pieces fit. |
| `/token start [label]` · `/token` · `/token stop` | Measure one task: calls · input · cache_write · cache_read · output, and USD. |
| `/spend [days]` | Cost per day and the five most expensive projects (default 7 days). |

## Options

Set them in `/plugin` or under `pluginConfigs` in `~/.claude/settings.json`.

| Option | Values | Default |
| --- | --- | --- |
| `language` | auto, en, vi, ru, he | auto |
| `band` | on, off | on |
| `panel` | auto, manual, off | auto |
| `rowCost` | on, off | on |
| `countdown` | minutes, seconds | minutes |
| `limits` | on, off | on |
| `agentShare` | on, off | on |
| `alerts` | on, off | on |
| `budgetUsd` | a number, or empty | empty |
| `utcOffset` | auto, or hours such as 7 | auto |
| `statusWrap` | on, off | on |

## How it works

- **Ledger:** every hook writes into one ledger: turns, speed, costs, context, plan limits and subagents. The band,
  the panel and the commands only read it. A value is written only when it changes, so the band redraws about once
  a minute while you are idle.
- **Costs:** the cost of a turn, of the session and of each subagent comes from Claude Code's own cost ledger. A
  subagent the engine does not list, such as one a workflow starts, is estimated from its token counts and list
  prices. While nothing runs, the mod reads the ledger every 15 seconds and once more as the session ends, so cost
  outside a turn, such as `/compact`, reaches `/spend` too.
- **Context after `/compact`:** the band shows `–` until the next answer, because Claude Code has no new figure yet.
- **Projects in `/spend`:** a project is the git repository holding the folder the session was opened in, so its
  worktrees and subfolders count toward it, and a `cd` in the shell moves nothing. Outside a repository it is that
  folder. The history is shared by all
  sessions, and each session adds to it without overwriting another's write.
- **Status line wrap:** a `statusLine` command is not told how wide the terminal is, so its line is cut at the
  edge. When the line is wider than the terminal, the mod breaks it at ` | ` or ` · ` into more rows, as many as the
  footer allows. A line that fits, or one with no separator, is left as it is.
- **Cache countdown:** Claude Code reports when the cache expires and whether it lives 5 minutes or 1 hour. That is one
  lifetime after the last main-thread request started, not after it ended. With nothing cached there is no countdown.
- **Plan limits:** Claude Code updates a session's limits only when that session gets a response. The mod keeps the
  newest reading of all sessions in its store, so an idle session still shows what another session just saw. A
  reading only goes down when the server reports a reset.

## Project layout

| Path | Contents |
| --- | --- |
| `plugins/session-meter/hooks/` | The mod: `register.tsx` wires the hooks; one file per part (ledger, band, panel, limits…). |
| `plugins/session-meter/types/` | The type contract of the mod's state. |
| `plugins/session-meter/notifier/` | The optional macOS notification app (Swift). |
| `tools/check.sh` | Validate, test and type-check in one command. |
| `tools/migrate_store.py` | One-time copy of data from session-band. |

## Development

```bash
bash tools/check.sh
```

The script runs `claude plugin validate`, `claude plugin test` (99 tests) and `tsc`. `tsc` needs the engine's type files, which Claude Code writes into the
mod folder when it loads the mod; without them that step is skipped, as it is on CI. CI runs the other two checks,
plus `design-kit check-mod --strict` for contrast, overflow and text size on the terminal and the desktop.

<!-- support:start -->
## Support the project

<p align="center">
  <img src="https://raw.githubusercontent.com/ngoviet/.github/main/assets/support/banner-v2.svg" width="560" alt="Built and maintained by one person in Việt Nam">
</p>

<p align="center">Free and open source. Your support pays for new device support, faster fixes and every release.</p>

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

<p align="center"><b>Crypto wallet, BNB Smart Chain (BEP20) only:</b><br><code>0xcbf0402b232cb24b4d998f09a4884f87b5f74750</code></p>

<p align="center">🇻🇳 VietQR: scan with any Vietnamese banking app, transfer note <code>Ung ho claude-meter-axi</code>. Thank you for keeping this project alive!</p>
<!-- support:end -->

## License

[MIT](LICENSE) © Ngô Đức Việt
