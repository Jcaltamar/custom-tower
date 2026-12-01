# Custom Tower

A Pi / Gentle Shell extension package that renders active sessions and Git worktrees as an interactive multi-floor tower UI.

## Features

- **Worktrees as floors**: Git worktrees appear as floors named after their worktree within the same project building.
- **`+ New floor`**: Select an existing worktree or create a new one directly from the tower UI.
- **Herdr workspace launch**: Open a floor in Herdr with automatic fallback to your terminal when Herdr is unavailable.
- **LAN access (`0.0.0.0:4747`)**: Serves the tower over LAN with token authentication and `Host`-matched `Origin` validation.
- **Separate buildings & keyboard navigation**: Non-worktree sessions appear as separate buildings; switch between them with `1`–`9`, `[` / `]`, or `←` / `→`.

## Disabling the Upstream Built-in Tower

To prevent `gentle-shell` updates from overriding this extension with the built-in tower, disable the upstream tower in your shell profile:

```sh
export GENTLE_TOWER=off
```

## Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `GENTLE_TOWER_PORT` | `4747` | Port for the tower HTTP/WebSocket server (`0` selects an ephemeral port). |
| `CUSTOM_TOWER` | — | Set to `off` to disable `custom-tower` without uninstalling it. |
| `GENTLE_TOWER` | — | Set to `off` to disable the upstream built-in tower in `gentle-shell`. |

## Installation & Publishing

### Build the web UI

`web/tower/dist` is gitignored, so build the web bundle after cloning or installing:

```sh
pnpm run setup:web
```

### Install as a Pi package

```sh
pi install git:https://github.com/<owner>/<repo>
```

Or add the repository URL / local path to `packages` in your `settings.json` (the package declares `"pi": { "extensions": ["./index.ts"] }`).

### Push to GitHub

```sh
git remote add origin git@github.com:<owner>/<repo>.git
git push -u origin main
```
