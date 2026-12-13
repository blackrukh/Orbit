# Orbit release engineering

## Current state

The repository includes a GitHub Actions **build** workflow and a manually triggered **draft release** workflow. These are scaffolds: they have not yet been run through GitHub CI, and distribution credentials have not been configured.

## Before shipping any executable

1. Ensure `npm run build`, `cargo test` (from `src-tauri`) and actual desktop builds pass on Windows and macOS runners.
2. Run basic smoke tests on a Windows PC and an M2 Mac. Check input devices, dialogs, game launch exit handling, emulator paths and diagnostics.
3. Review bundled third-party dependencies and their licenses.
4. Set up Apple signing and notarization for macOS downloads; consider Windows code signing to reduce security prompts.
5. Generate an **Orbit-specific Tauri update signing keypair**. Keep the private key as a protected GitHub Actions secret, never in Git. Configure the public key and authenticated update feed in `tauri.conf.json` only when ready.
6. Test updater signatures with staged prerelease builds, verify restart behaviour and implement a recovery procedure for failed updates.
7. Publish SHA-256 checksums for the final bundles and document minimum OS versions that were actually tested.
8. Ensure legal and privacy notices reflect all enabled network features.

## CI

`.github/workflows/build.yml` tests the UI and bundles Windows and macOS artifacts for manual download from GitHub Actions after the repository is pushed. `.github/workflows/release.yml` creates a **draft** prerelease when triggered manually. Neither publishes a stable production release by default.

## No self-updater yet

**Do not advertise automatic Orbit updates as working in v0.1.0.** The Tauri updater requires a signed manifest and release endpoints, none of which is safely provisioned at this stage. Update preferences in Settings display this status rather than pretending updates are available.
