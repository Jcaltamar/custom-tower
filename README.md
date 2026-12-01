# Custom Tower

A Pi / Gentle Shell extension package that replaces the built-in `/gentle:tower` with an interactive multi-floor tower UI featuring Git worktree floors, `+ New floor` creation, Herdr workspace launching, and LAN access.

## Overview & Architecture

### Replacing the built-in `/gentle:tower`

`custom-tower` registers the `/gentle:tower` command via `"pi": { "extensions": ["./index.ts"] }` in `package.json`. Because it lives outside `gentle-shell`'s managed package directory—either locally at `~/.gentle-shell/agent/extensions/custom-tower/` or installed via `pi install git:https://github.com/Jcaltamar/custom-tower`—`gentle-shell` updates will not overwrite it.

Set `GENTLE_TOWER=off` in your environment so `gentle-shell`'s upstream built-in tower stays disabled and does not conflict with `custom-tower`.

### Buildings vs. Floors

- **Buildings**: Sessions are grouped into buildings by `s.project.repoRoot || s.project.cwd`. For Git repositories, `detectGitProject` resolves the canonical repository root via `git rev-parse --git-common-dir`, so all worktrees of the same repository share **one building**. Non-Git folders and distinct repositories each get their own separate building.
- **Floors**: Each live Gentle Shell session renders as a floor inside its building. In a Git repository, the floor title is the `worktreeName` (basename of `git rev-parse --show-toplevel`) and the subtitle includes the current branch (`git branch --show-current`).

## Features & Keyboard Shortcuts

### Worktree Floors & `+ New floor` (`N`)

- Opening **New floor** (`N` or the lobby button) queries `api/worktrees` (`git worktree list --porcelain`) for the active building and lists every existing worktree along with its active session count (`abierto(s)`).
- Selecting **`+ Crear nuevo worktree…`** creates a new worktree under `<parent>/<repo>-WORKTREES/<name>` with an optional branch name (defaults to `<name>` if left blank; checks out an existing branch or creates a new one with `git worktree add -b`).

### Herdr Integration & Terminal Fallback

- When `HERDR_ENV=1` or `HERDR_SOCKET_PATH` is set (on macOS/Linux), launching a new floor runs:
  1. `herdr workspace create --cwd <path> --label <name> --no-focus`
  2. `herdr pane run <root_pane> <script>`
- The generated launch script exports `GENTLE_TOWER=off` so the spawned session uses `custom-tower` instead of the upstream built-in tower.
- If Herdr is unavailable or fails, `custom-tower` falls back to the OS terminal:
  - **Linux**: `x-terminal-emulator -e <script>`
  - **macOS**: `open -a Terminal <script>`
  - **Windows**: `wt.exe` (Windows Terminal) or `cmd.exe`

### Network Exposure (`0.0.0.0:4747`)

- The HTTP/SSE server binds to `0.0.0.0` on port `4747` by default (override with `GENTLE_TOWER_PORT`).
- `/gentle:tower` notifies both the local URL (`http://127.0.0.1:4747/<token>/`) and any non-internal IPv4 LAN URLs (`http://<lan-ip>:4747/<token>/`).
- Every request requires the per-launch 24-byte `base64url` path token (verified with `timingSafeEqual`), and `Origin` headers are validated against the request's `Host` header (with `Origin` required on `POST` requests).

> **Security note:** Traffic—including the URL token and session data—is served over plain HTTP. Only use LAN URLs on trusted local networks.

### Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `1`–`9` or `Alt+1`–`9` | Jump to building `1`–`9` |
| `[` / `]` or `←` / `→` | Cycle through buildings |
| `Ctrl+1`–`9` / `Cmd+1`–`9` | Select floor `1`–`9` inside the current building |
| `N` | Open `+ New floor` for the current building |
| `T` | Open Intercom on the selected floor (or the first floor) |
| `?` | Open the interactive tour (`←`/`→` step through, `Esc` closes) |
| `Esc` | Close modals, Intercom, task list, or clear floor selection |

## Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `GENTLE_TOWER` | — | Set to `off` to disable the upstream built-in tower in `gentle-shell`. |
| `GENTLE_TOWER_PORT` | `4747` | Port for the tower HTTP/SSE server (`0` selects an ephemeral port). |
| `CUSTOM_TOWER` | — | Set to `off` to disable `custom-tower` without uninstalling it. |
| `ENGRAM_URL` | `http://127.0.0.1:7437` | Local Engram HTTP API URL used by the read-only Engram library modal. |

## How to Test Locally

### Quick test in a new session

Start an isolated session without modifying existing sessions:

```sh
GENTLE_TOWER=off gentle-shell
```

Then run `/gentle:tower` inside the session.

### Manual feature checks

- **Multi-worktree floors**: Open two `GENTLE_TOWER=off gentle-shell` sessions in two different worktrees of the same Git repository, then run `/gentle:tower`. Both sessions appear as floors inside the same building, labeled with their worktree name and branch.
- **`+ New floor` in Herdr**: Inside a Herdr session (`HERDR_ENV=1` or `HERDR_SOCKET_PATH` set), press `N`, pick an existing worktree or `+ Crear nuevo worktree…`, and verify a new Herdr workspace opens with `GENTLE_TOWER=off` and joins the building as a floor.
- **Separate buildings & shortcuts**: Open a session in a non-Git folder or another repository. Verify it renders as a separate building and switch with `1`–`9`, `Alt+1`–`9`, `[` / `]`, `←` / `→`, and `Ctrl/Cmd+1`–`9` for floors.
- **LAN access**: Check the `/gentle:tower` notification for `http://<lan-ip>:4747/<token>/` and open it from another device on the same LAN.

### Automated tests & web build

```sh
node --experimental-strip-types --test tests/*.test.ts
pnpm run typecheck:web
pnpm run build:web
pnpm run setup:web
```

## Installing from GitHub (`Jcaltamar/custom-tower`)

1. Disable the upstream built-in tower (add this to `~/.bashrc` or `~/.zshrc` to persist across shells):

   ```sh
   export GENTLE_TOWER=off
   ```

2. Install the package with Pi:

   ```sh
   pi install git:https://github.com/Jcaltamar/custom-tower
   ```

   `postinstall` runs `scripts/ensure-web-built.mjs` automatically to install and build `web/tower` if `web/tower/dist/index.html` is absent.
