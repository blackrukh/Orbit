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
