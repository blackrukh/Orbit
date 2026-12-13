<div align="center">

<img src="public/orbit-logo.png" width="128" alt="Orbit ringed-planet logo" />

# ORBIT

**One universe for your games.**

A space-inspired, controller-friendly desktop frontend for your legally obtained console game collection.

**Windows · macOS (Apple Silicon) · Local-first · In development**

![Status](https://img.shields.io/badge/status-early%20alpha-5c9fff) ![Version](https://img.shields.io/badge/version-0.3.0--alpha-78b7fa) ![Framework](https://img.shields.io/badge/Tauri-2-4bb9ba)

</div>

> [!IMPORTANT]
> **Bring your own games, system firmware and BIOS.** Orbit is a launcher and management interface. **It does not include, distribute, download, or provide links to copyrighted game copies, ROMs, ISOs, commercial game updates, keys, firmware or BIOS files.** You are responsible for obtaining and using your own files lawfully. Orbit is not affiliated with Nintendo, Sony, Microsoft, or any emulator project. See [LEGAL.md](docs/LEGAL.md).

## What is Orbit?

Orbit brings your **Nintendo**, **PlayStation**, and **Xbox** libraries into one XMB-inspired home screen. It aims to make game browsing, emulator configuration, local mod organization, diagnostics, and controller navigation feel like a single coherent application rather than a collection of shortcuts. The interface uses animated orbital backgrounds, glass panels, and per-platform color accents.

The original project takes design inspiration from console interfaces, XOrA, and the general Frutiger Aero aesthetic, but is not a fork of or affiliated with those projects.

![Orbit visual design concept](docs/design-concept.png)

*Visual design concept approved during planning — not a screenshot of the current alpha desktop build.*

## Feature status

**v0.3 development source:** The updater, emulator extraction and animated UI improvements are in progress and must pass CI and Windows testing. The latest published GitHub Release remains v0.2.1 until v0.3 is built and published.

Orbit is being built in milestones. This table distinguishes features implemented in the current source from future plans. **Do not interpret planned items as working.**

| Feature | Status in the v0.3 development source |
| --- | --- |
| More cinematic XMB-inspired space scene; Nintendo red, PlayStation blue, Xbox green | ✅ New visual pass; aesthetic needs testing and refinement |
| Browserable game libraries, carousel / grid / list | ✅ Implemented |
| First-run wizard: folder, platforms, controller, theme | ✅ Implemented |
| Game scanning of supported files and common PS3 folder layouts | ✅ Initial implementation |
| Add game file manually; rename, favourite and remove from library | ✅ Implemented |
| Custom local cover artwork | ✅ Implemented (automatic metadata/artwork not yet) |
| Emulator detection and manual executable configuration | ✅ Initial implementation |
| Custom emulator executable + launch arguments | ✅ Implemented |
| Direct process launching, exit monitoring and playtime | ✅ Initial implementation; varies by backend |
| Diagnostics, path health check and sanitized report export | ✅ Implemented |
| Local mod-package import and inventory | ✅ Implemented; **not deployed/activated** |
| Controller-first spatial focus across wizard, Home, libraries, settings and dialogs | 🧪 Implemented using Gamepad API; requires real-device testing |
| Built-in official emulator package downloads | 🧪 Opt-in, official upstream feeds; ZIP and 7z auto-extraction; DMG requires manual setup; see below |
| Mod catalogue search, installation, updates, conflicts and presets | ⏳ Planned |
| Signed Orbit auto-updater | 🧪 Windows Update Center implemented; **signing secrets + publish metadata required**, see [UPDATER.md](docs/UPDATER.md) |
| Automated save backups and cross-device save sync | ⏳ Planned |
| Native Switch workflow integrations (NX2Apple, nxnative, etc.) | ⏳ Planned and dependent on external tool compatibility |
| Automatic game artwork and metadata matching | ⏳ Planned |
| PS4/shadPS4 and experimental Xbox 360 integrations | 🧪 Adapter presets only; game compatibility varies |

## Supported library categories

There are **three top-level categories**. Individual consoles live inside these libraries, **not** in the Home navigation.

| Library | Recognized consoles | Typical backend |
| --- | --- | --- |
| Nintendo | Wii, Wii U, Switch | Dolphin, Cemu; Switch native app/custom integration where available |
| PlayStation | PS2, PS3, PS4 | PCSX2, RPCS3, shadPS4 |
| Xbox | Xbox 360 | Xenia Canary (Windows), XeniOS or a custom compatible tool (macOS) |

**Compatibility warning:** The existence of a library entry or emulator preset does **not** guarantee that an emulator accepts that game's file format or runs it correctly. For instance, PS3/PS4 package installation is generally a separate emulator-specific step, and many experimental platform adapters require special preparation. Orbit never bypasses restrictions imposed by the emulator.

## Requirements

### For end users (once installers are published)

- Windows 10/11 (64-bit), or a supported macOS release; Apple Silicon is the primary Mac target.
- A working GPU driver and sufficient disk space for **your own** games and installed emulators.
- Any emulator-required system firmware, BIOS or other prerequisites **provided by you**.
- Windows WebView2 runtime (typically present on current Windows installations).
- A controller is optional. Orbit can be used with mouse and keyboard.

Normal CI builds are **unsigned development artifacts**, not a production release. Signed Windows releases require the updater signing key configured in GitHub Actions. Mac notarization is not configured. Mac app signing and notarization are also not configured. **The v0.2.1 release passed Windows and macOS CI. The new v0.3 work has not yet passed CI or been tested on real hardware.**

### For developers

- Node.js **20.19+ or 22+** and npm.
- Stable **Rust** toolchain and Cargo.
- Tauri 2 [platform prerequisites](https://v2.tauri.app/start/prerequisites/).
- On Windows: Microsoft C++ Build Tools and WebView2.
- On macOS: Xcode Command Line Tools. Apple Silicon preferred.

## Install & run from source

```bash
git clone https://github.com/blackrukh/Orbit.git
cd Orbit
npm install
npm run desktop:dev
```

Or use a browser-only **interface preview** (does not read your files or launch emulators):

```bash
npm install
npm run dev
```

Visit the local Vite address shown in the terminal. Browser preview displays fictional sample titles and a "Preview mode" banner. Real desktop features require `npm run desktop:dev`.

### Build desktop installers

```bash
npm run desktop:build
```

Tauri creates platform-specific bundles under `src-tauri/target/release/bundle/` when its dependencies are installed and the build succeeds. **Build Windows binaries on Windows and macOS binaries on macOS.** A GitHub Actions workflow is included for both platforms; consult the Actions tab for the latest CI results before relying on produced artifacts.

## First run

Orbit's first launch wizard walks through:

1. Welcome and local-only/legal notice.
2. Choose an absolute path for the Orbit data directory.
3. Choose the console formats to scan.
4. Select your emulators to download within Orbit; approve official release packages or link installations you already have. ZIP and 7z packages are extracted when supported; some formats still require manual installation.
5. Choose your controller prompt style (DualSense is the default).
6. Choose a visual theme and enter Orbit.

To complete setup on the desktop build, the chosen data folder must be writable. You can preview the wizard later via **Settings → Library & Storage → First-run experience**.

## How to play

- From **Home**, choose Nintendo, PlayStation, or Xbox.
- Click a game cover or press **Enter / Cross** to start it using its configured emulator.
- Select **Details** or press **F1 / Options** to open a game's details page.
- From Details, adjust a compatible emulator selection, import custom cover art, toggle favourite or visit **Mods & Patches**.
- **Esc / Circle** navigates back.
- In **Emulator Manager**, locate existing emulator executables. Custom tools can use `{game}` in their launch arguments to substitute the selected game's absolute path (passed safely as a process argument, not a shell command).

### Controller navigation (v0.3 development)

The setup wizard **and the entire interface** use the same controller focus system. On supported controllers: D-pad or left stick moves between highlighted elements; Cross / A activates; Circle / B returns; Options / Triangle opens details from the library; L1 / R1 changes libraries or main sections. Gamepad focus uses a softly illuminated gliding selection; keyboard focus keeps its accessible outline. Keyboard arrows, Enter, Escape and F1 also work; mouse remains supported.

Gamepads are read through the operating system's embedded webview Gamepad API. Although DualSense detection works on the user's initial Windows test, support varies across WebView2/WebKit and Bluetooth/USB. **Native SDL3 input is planned, not yet implemented.** Keyboard/mouse remain available if a controller is not exposed.

## Built-in emulator package downloads (v0.3 development)

Orbit now includes **Download** buttons in the **setup wizard** and **Emulator Manager**. Selecting one or more emulators first retrieves release metadata from the publisher's own distribution channel; Orbit then shows the project, version, exact file, approximate size and published SHA-256 digest (when supplied) in a **controller-navigable approval dialog**. Nothing downloads until approved.

- **Official upstream sources only:** Dolphin's official auto-update JSON feed (not the bot-protected HTML download page); Cemu, PCSX2, RPCS3, shadPS4 and Windows Xenia Canary official GitHub release repositories. Third-party mirrors and arbitrary download URLs are not accepted.
- **Download on demand:** emulator binaries are **not bundled into Orbit's installer**. This prevents redistributing out-of-date, large or differently licensed packages; the download itself happens entirely inside Orbit.
- **Safety:** HTTPS; 2 GB compressed download limit; SHA-256 verification when the upstream GitHub release supplies a digest; restricted archive entry names and symlinks; 4 GB extracted-size limit; extraction into a versioned directory; download/extraction progress and local diagnostics. Unverified packages are explicitly disclosed in the approval dialogue.
- **ZIP:** safely extracted in Orbit/Emulators and configured automatically **when the expected executable is found**.
- **7z and DMG:** currently **downloaded within Orbit**, but require manual extraction/installation and linking. macOS Gatekeeper, third-party prerequisites, and each emulator's install rules still apply. Orbit never runs downloaded installers silently.
- **Compatibility is not guaranteed.** Official release assets and naming conventions can change; if the feed has no matching platform build, Orbit explains the problem and offers the manual executable selection fallback. Switch native conversion tools require separate adapters.

**Legal distinction:** Only the *emulator application packages* come from official public distribution channels. Orbit **never** downloads games, ROMs, ISOs, BIOS, firmware, console keys or proprietary commercial patches. See [LEGAL.md](docs/LEGAL.md).

## Mod Hub: important limitations

The current Mod Hub is an **inventory** for local packages. Imported files are copied under `Mods/Downloads/<game-id>/` and recorded as **stored only**. They are **not automatically extracted, installed, enabled, patched, or executed**. We are deliberately implementing validated per-emulator adapters before permitting one-click deployment. External source buttons navigate to third-party sites and do not install anything.

When installing mods manually, use a trusted source, scan downloads, inspect archives, and keep backups of game and save data. Never run arbitrary untrusted scripts.

## Diagnostics / reporting an issue

Orbit writes local diagnostic events under your chosen `Data/Logs` directory. The app also has **Diagnostics → Run health check** and **Export report**. The exported JSON report contains operational status and a bounded history of errors; home and Orbit root paths are redacted where possible.

**Before sharing a report**, open it and check for anything personal: a third-party executable's errors may contain sensitive information. Orbit does not upload reports automatically.

Report reproducible issues with your OS, Orbit version, emulator name/version, reproduction steps, and a **reviewed** sanitized diagnostic export. Do not share copyrighted game images, keys, BIOS, firmware, account credentials, or personal paths.

## Updates

- **Orbit itself:** planned signed auto-update on launch. Not enabled in v0.2 because update signing credentials and a release feed have not been provisioned.
- **Emulators / mods:** planned launch-time checks with **notification-only** installation approval.
- **Commercial game updates:** Orbit cannot provide licensed patches or download proprietary updates. Users must obtain them through legitimate sources and follow emulator-specific installation procedures.

See [Releasing](docs/RELEASING.md) for the checklist required before enabling the updater.

## Documentation

- [Architecture](docs/ARCHITECTURE.md) — backend commands and integration boundaries.
- [Development roadmap](docs/ROADMAP.md) — planned milestones and priorities.
- [Legal notice](docs/LEGAL.md) — bring-your-own content, third-party projects, trademarks.
- [Release process](docs/RELEASING.md) — GitHub Actions, signing and installer verification.
- [Contributing](CONTRIBUTING.md) — project currently not accepting external changes.
- [Security policy](SECURITY.md) — responsible disclosure and safe defaults.
- [Changelog](CHANGELOG.md) — release notes.
- [Branching and reviews](docs/BRANCHING.md) — `main`, `develop`, feature and bug-fix workflow.
- [CI triage](docs/CI_TRIAGE.md) — diagnosed build errors and Dependabot PR review.

## Credits

- **Project creator, sole developer & maintainer:** [@blackrukh](https://github.com/blackrukh) — features, UI, bug fixes and releases.
- **Tauri**, **Rust**, **React**, **TypeScript**, **Vite**, and **Lucide** — application tools and libraries; their respective licenses apply.
- **Special thanks / inspiration:** [XOrA](https://github.com/aandujar98/xora) for its console-style interface approach, **Lichii** for mod-management inspiration, and **SUMEE!** for the idea of a unified emulator experience. Orbit is an independent project and is **not affiliated with, endorsed by, or a fork of** these projects.
- **Visual inspiration:** PlayStation-style XMB navigation and Frutiger Aero aesthetics. All named brands remain the property of their respective owners.
- **Emulators / tools:** Dolphin, Cemu, PCSX2, RPCS3, shadPS4, Xenia/Xenia Canary, XeniOS and third-party Switch tooling are independently developed by their respective contributors. Orbit does not contain their binaries or source code. Check each project's website and license before using or redistributing it.

## License and contributor policy

**Source available; all rights reserved at this stage.** Making this repository public does not automatically give permission to copy, modify, or redistribute its original source or artwork. See [LICENSE.md](LICENSE.md). Third-party components retain their own licenses.

External contributions are **not currently being accepted** while the architecture is being established. Issues and feedback are welcome; external code contributions are not currently accepted.

---

<div align="center"><strong>◉ ORBIT</strong><br/>Built for your collection. Bring your own universe.</div>

## Windows test builds and releases

GitHub Actions always wraps its downloadable build artifacts in ZIP files; that is a GitHub Actions transport format.
Orbit's **published GitHub Releases** are different: the custom Windows download is now a **single NSIS `.exe` installer** with no extra ZIP wrapper. To prepare one after CI passes, run **Actions → Draft Windows NSIS EXE pre-release → Run workflow** on `main`, then review and publish the resulting draft Release.

A successful CI build proves the code compiles, not that the installed UI starts successfully. The `smoke:boot` test now exercises preview, desktop setup and desktop-library startup in a simulated DOM. On Windows, always install the build with the latest version number. Orbit v0.2.1 was intentionally version-bumped so NSIS can replace earlier v0.2.0 alpha installations cleanly. No updater is included in this alpha release.

## Built-in Orbit updates (v0.3 development)

Once v0.3.0 has been **signed and manually installed**, Orbit can check newer **published** GitHub prereleases, request controller-friendly confirmation, verify the Tauri updater signature and install the Windows NSIS EXE in-app. No additional GitHub Release asset is needed: an update manifest is written to a dedicated repository branch on release publication. No private signing material is stored in Git. macOS installer updates remain future work. Maintainer setup: [docs/UPDATER.md](docs/UPDATER.md).
