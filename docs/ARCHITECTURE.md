# Architecture · Orbit v0.1

## Principles

1. **Local-first.** No mandatory account, external login or remote control.
2. **Shell-free game launching.** Rust `std::process::Command` receives an explicit executable and argument vector; `{game}` is substituted into argument values, not an interpolated shell string.
3. **Modular emulator adapters.** A game belongs to a console; an emulator configuration declares supported consoles. Future adapters can provide detection, launching, status, update checks, patches and saves independently.
4. **Safe diagnostics.** Record bounded operational events and export a report that deliberately excludes files, credentials and firmware. Review exports before sharing.
5. **No unauthorized content distribution.** Artwork/metadata and mod integrations must operate under third-party terms and respect author permissions.

## Components

```text
React + TypeScript + Vite
  src/App.tsx        screens: setup / home / library / details / mods / emulators / settings / stats / diagnostics
  src/types.ts      app state types and helpers
  src/api.ts        typed invoke + browser-preview guards
  src/style.css     visual system, orbital motion, cards and responsive layouts
         │
         ▼ Tauri commands
Tauri 2 + Rust (src-tauri/src/lib.rs)
  Store             portable JSON state, bootstrap path in OS app config
  Scanner           folder enumeration for known extensions and PS3 game layout
  Emulators         default map, PATH/common-directory detection, custom executable configuration
  Launcher          child process + arguments, exit monitoring, playtime updates
  Mod inventory     copies selected mod files for later adapter-managed installation
  Diagnostics       local JSONL events, health checks, report export
```

The current backend stores `Data/state.json` as human-readable JSON. SQLite migration is planned when library scale and concurrent data handling warrant it; **SQLite is not implemented in this release**.

## Rust commands

- `app_snapshot`: load current state.
- `complete_setup`: validate root folder, create categories, persist bootstrap pointer and settings.
- `scan_library`: walk selected console folders, add new files without clearing favourites or playtime.
- `add_game`, `remove_game`, `rename_game`, `toggle_favorite`: manage library records without deleting originals.
- `set_game_artwork`, `game_artwork`: link local cover files and return limited-size previews.
- `configure_emulator`, `refresh_emulator_detection`: connect/reconnect installed executables.
- `add_custom_emulator`, `set_emulator_args`, `assign_emulator`: custom launch configuration.
- `launch_game`: start a native application or external emulator and monitor process exit.
- `import_mod`: copy a user-selected package to the local mod inventory; **does not deploy a mod**.
- `health_check`, `export_diagnostics`, `report_frontend_error`: path validation and failure telemetry stored locally only.

## Process monitoring limitations

Some emulator frontends and macOS `.app` launching methods spawn another process and exit promptly. In that case, measured process lifetime is **not** identical to gameplay time. Future integrations will detect and follow appropriate subprocesses where feasible. Save locations are also emulator-specific; do not assume every save lives inside `Orbit/Saves`.

## Backend security boundaries

- UI cannot choose arbitrary shell commands; it can only configure a user-selected executable path and argument array, and Rust does not invoke a shell.
- Non-native game paths require a supported emulator executable.
- Mod archives are **not** extracted or executed automatically.
- Paths are stored locally and not sent to Orbit servers.
- Custom executables remain an intentionally powerful advanced feature; users must trust any programs they select.
- Diagnostic export sanitizes known home/Orbit paths but is not a complete secret scanner; user review is required.

## Known structural work

- Replace initial webview gamepad support with a reliable native SDL3 input service.
- Introduce database migrations and SQLite once multiple metadata/catalogue adapters arrive.
- Move blocking scan operations off the main Tauri command thread, with progress events.
- Add per-emulator adapters for `--no-gui` launch semantics, save locations, patches and update channels.
- Validate code-signing and official-source installation flows before enabling auto-updates or emulator auto-installation.
- Add frontend and Rust integration tests and a comprehensive error taxonomy.
