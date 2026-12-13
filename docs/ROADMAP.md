# Orbit roadmap

Orbit is under active initial development. Dates are deliberately not promised; scope depends on platform testing and third-party tool support.

## Milestone 0.1 — Foundation (source prototype)

- [x] First-run wizard (welcome, storage, consoles, emulator info, controller prompts, theme).
- [x] Dark cosmic Home; Nintendo / PlayStation / Xbox categories.
- [x] Game carousel, grid, list, details pages, custom covers and favourites.
- [x] Filesystem scan, manual game registration, manually configured emulator launch.
- [x] Initial monitoring, playtime and recent activity.
- [x] Mod inventory with local package import (no deployment).
- [x] Emulator Manager, diagnostics health check and export.
- [x] Repository docs, legal/credits, and proposed Windows + macOS CI.
- [ ] Validate Windows and Apple Silicon desktop builds and complete smoke tests.

## Milestone 0.2 — Robust emulation adapters

- [ ] Test per-emulator launch commands using supported user-supplied sample files.
- [ ] Direct game launch and GUI fallback for Dolphin, Cemu, PCSX2, RPCS3, Xenia/XeniOS, shadPS4.
- [ ] Console file format / directory handling and per-game identification.
- [ ] Native macOS `.app` handling, PATH and application bundle detection.
- [ ] Emulator-specific startup health checks and error classifications.
- [ ] Native gamepad support using SDL3 (DualSense prioritized).
- [ ] Add local image cache and optional metadata search with license-aware APIs.

## Milestone 0.3 — Installation & update framework

- [ ] Safe official-source emulator download manager, integrity checks and user approval.
- [ ] Signed Orbit auto-updates with CI release signing and rollback strategy.
- [ ] Notify-only emulator and mod update checks at application startup.
- [ ] Optional updates to compatible game patches from authorized sources (never proprietary update distribution).

## Milestone 0.4 — Mod Hub

- [ ] Search approved mod catalogues and user-added compatible repositories.
- [ ] Per-game version/serial compatibility checks.
- [ ] Verified archive parsing, install preview, backups, reversible deployment.
- [ ] Native per-emulator patch + cheat adapters, enable/disable, conflicts, dependencies.
- [ ] Presets for mod configurations (not general game-graphics profiles).

## Milestone 0.5 — Save/data and sync

- [ ] Automatic versioned save backups using emulator-specific paths.
- [ ] Restore interface with verification and confirmations.
- [ ] Optional sync through user-configured storage; no Orbit account required.
- [ ] Conflict detection for divergent devices.
- [ ] Expanded statistics and playtime accuracy.

## Milestone 1.0 — Public installers

- [ ] Windows signed installer and macOS signed/notarized DMG.
- [ ] Reliable controller-first keyboard/gamepad onboarding.
- [ ] Performance budgets, accessibility and reduced-motion testing.
- [ ] Security review for mods and custom repositories.
- [ ] Release notes and compatibility coverage with test matrix.
