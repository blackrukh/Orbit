# Orbit v0.3 signed Windows updater

**Maintainer:** blackrukh. Orbit is a controller-first Tauri 2 frontend. **Never commit or paste private signing keys, passwords, or GitHub credentials into a public issue, PR, or chat.**

## What users see

Orbit > Settings > **Orbit Update Center** checks for preview releases when Orbit opens and when **Check now** is activated. If the current build was compiled with a valid public update key and a newer signed version is published, Orbit displays the release and requires a separate **Update now** confirmation. The built-in Tauri updater downloads the EXE, checks its signature, and invokes the Windows installer. Game libraries and user configuration remain under their chosen Orbit root; updating the app does not erase it.

**Important:** v0.2.x lacks the updater, so users must install v0.3.0 once. The *first* verified in-app upgrade will be v0.3.0 -> v0.3.1 or newer. This is implemented for **Windows x64**; macOS continues to run CI but is not an auto-update distribution channel yet.

## One-time signing setup (performed by blackrukh)

1. Install Node.js and Orbit's `npm` dependencies locally. Generate a **new, Orbit-specific** update keypair on a trusted computer, for example with Git Bash:

   ```bash
   npm run tauri -- signer generate -w "$HOME/.tauri/orbit-update.key"
   ```

   The CLI prompts you for a key password; store it in your password manager. Keep `orbit-update.key` OFF GitHub. Keep secure offline backups of the private key and password. If lost, existing installations cannot verify newly signed updates with a different key.

2. In **GitHub > Orbit > Settings > Secrets and variables > Actions**, add repository **Secrets**:
   - `TAURI_SIGNING_PRIVATE_KEY` = entire private key file content (or a valid path on the Windows build runner, but secret *content* is preferred).
   - `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` = the password entered during key generation.

   Add repository **Variable** (not a secret):
   - `ORBIT_UPDATER_PUBLIC_KEY` = entire corresponding `.pub` file content.

3. Keep `main` protected. Merge v0.3 code only after Windows and macOS checks pass. Verify the actual installed app on Windows before publishing new versions. The ordinary CI workflows deliberately DO NOT generate signed update artifacts. The release workflow creates a temporary Tauri updater configuration using the public key repository variable and the preview manifest endpoint; it is required when `bundle.createUpdaterArtifacts` is enabled. The private key is provided to the Tauri signer only through GitHub Actions secrets.

## Publishing an update

1. Raise versions **together** in `package.json`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`, and changelog. Do not reuse a previous tag; newer versions must increase according to SemVer.
2. Open **Actions > Draft Windows NSIS EXE pre-release > Run workflow > main**. The workflow builds an **NSIS EXE + private `.sig` on CI**, and creates a **draft prerelease** with precisely ONE downloadable user-facing asset: `Orbit_*_x64-setup.exe`. The `.sig` is recorded in an HTML comment in the release body; it is NOT published as a second asset.
3. Review the draft's attached installer and version. Publish the draft in the GitHub website. The `release.published` workflow extracts the public signature and writes a Tauri-compatible `update/preview.json` manifest to the separate `release-metadata` branch.
4. Confirm the updater manifest exists at:

   ```text
   https://raw.githubusercontent.com/blackrukh/Orbit/release-metadata/update/preview.json
   ```

   This JSON metadata is **not** a Release download and contains no private secrets. It references the sole public EXE and its signature. Its platform key is `windows-x86_64`.
5. Test **Check now -> Update now** on an older, previously signed Windows build. Test closing/relaunch and preservation of the local game library. If the metadata job fails, do not announce in-app updates; inspect its GitHub Actions logs and fix the workflow.

The preview update channel intentionally follows **published GitHub prereleases**, not source commits or GitHub Actions artifacts. Stable channel support can be added later. The update is cryptographically verified using the public key **embedded at build time**, independent of the metadata host.

## Release safety and limits

- Installations that lack an embedded signing public key display **Setup needed**; they cannot enable secure updates without installing a correctly signed build first.
- Orbit never auto-installs an update, interrupts a running game, or downloads unsigned app binaries. Users approve the target version before installing.
- The single public release asset requirement applies to **custom assets**. GitHub automatically adds built-in *Source code (zip/tar.gz)* links to every release.
- GitHub Actions artifact downloads, unlike GitHub Release assets, are always ZIP-wrapped. Use the published GitHub Release for a direct `.exe` download.
- Windows Authenticode signing is separate from Tauri's updater signing and may still be needed to reduce SmartScreen prompts. macOS updater/signing/notarization is future work.
