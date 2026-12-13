# Orbit v0.1 — Validation Status

## Checks performed during scaffolding

- TypeScript/TSX syntax parsed without errors using the TypeScript compiler API.
- A lightweight ambient-module TypeScript check passed for the frontend's own state and API usage. **This does not replace type-checking against actual installed React/Tauri type packages.**
- GitHub Actions YAML and Dependabot/issue template YAML parsed successfully.
- Desktop icons exist in `.png`, `.ico`, and `.icns` formats.
- Rust code was reviewed for basic API shape and balanced brackets, but could not be compiled in the authoring environment.

## Important unverified items

- `npm install` could not reach the package registry from the authoring environment (network DNS unavailable).
- Rust and Cargo are not installed in that environment, so `cargo test` and Tauri builds could not run.
- Windows and macOS GUI rendering and all emulator launch arguments have **not** been tested against real executables yet.
- Code signing, notarization, official auto-installers, update feeds, mod deployment, save backup and sync are **not** implemented in this version.

## First machine test checklist

1. Install Node, Rust, and required Tauri platform packages.
2. Run `npm install` and `npm run build`.
3. Run `cd src-tauri && cargo test`.
4. Run `npm run desktop:dev`.
5. Complete the first-run wizard and inspect the created data folders.
6. Add a harmless test file with a supported extension inside an appropriate folder and check it appears in the UI.
7. Link a known trusted emulator executable; verify correct launch behaviour with a legally obtained game file.
8. Exercise rename, remove, favourite, cover import and diagnostics export.
9. Repeat on Windows and Apple Silicon macOS, including DualSense via USB and Bluetooth if possible.

After CI is connected, record build status and reproducible issues against the exact commit.

## v0.2 controller-first / emulator-download regression checklist

1. Start from a fresh Orbit configuration. Use **only DualSense D-pad + Cross + Circle** to navigate welcome → storage (folder picker may require OS interaction) → platforms → emulator selection → controller choice → theme → finish. Confirm one clearly visible focus rectangle at every stage.
2. In setup, select/exclude Dolphin, PCSX2 or Cemu; press Download. Verify the approval dialog names the **official source, exact asset and size**, and Circle cancels without downloading anything.
3. Confirm a package from a supported OS. Verify responsive progress, checksums when provided, destination under `Emulators/Downloads`, and ZIP extraction inside the versioned `Emulators/<id>/` folder.
4. On Windows validate at least one 7z download is explicitly marked *downloaded, manual extraction required*. On M2 macOS validate DMG is *downloaded, manual installation required*. Never auto-launch an installer.
5. Attempt a simulated download interruption and verify `.orbit-part` is cleaned and Diagnostics shows the failure. No downloaded content is executed during download or extraction.
6. Navigate Home, console libraries, details, mods, emulator manager, settings and diagnostics entirely using D-pad, left stick, confirm, back, Options and L1/R1. Test mouse and keyboard in parallel.
7. Validate visual colours: Nintendo rose/red, PlayStation blue, Xbox green; the animated space artwork remains clear at 1920×1080 and 1280×720 with no blocked buttons.
8. Try a library with a large number of cases; the focused cover should be brought into view and launching via Cross should work. Options should open details, not launch.
9. Confirm no ROM, BIOS, key or firmware downloading is possible from the new installer feature.
