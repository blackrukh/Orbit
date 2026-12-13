# Orbit release process

**Owner:** blackrukh. **Orbit is an early alpha.** CI success is not real-device verification.

For the Orbit v0.3+ **signed Windows in-app updater and single NSIS EXE release**, follow the complete steps in **[UPDATER.md](UPDATER.md)**.

1. Merge only PRs passing Windows and macOS CI. Test the built Windows app and controller setup on real hardware.
2. Increment the application version consistently across `package.json`, `src-tauri/Cargo.toml` and `src-tauri/tauri.conf.json`.
3. Ensure signing secrets and the `ORBIT_UPDATER_PUBLIC_KEY` variable are configured per `UPDATER.md`.
4. Manually trigger `.github/workflows/release.yml` on protected `main`. It creates a draft prerelease with **one custom asset**: the Windows NSIS `setup.exe`. MSI, ZIP and macOS installer assets are not published.
5. Review the draft, then **Publish release**. The subsequent workflow writes a signed static update manifest to `release-metadata/update/preview.json` so older signed installations can update from within Orbit.
6. Validate the updater manifest and an actual update on Windows. Confirm game library, controller settings and emulator paths survive.

The Windows Tauri updater requires its own cryptographic signature. It is not equivalent to optional Windows code signing. Mac remains a CI target but not an auto-updated release channel yet.
