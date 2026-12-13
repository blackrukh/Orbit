<div align="center">

<img src="public/orbit-logo.png" width="128" alt="Orbit ringed-planet logo" />

# ORBIT

**One universe for your games.**

A space-inspired, controller-friendly desktop frontend for your legally obtained console game collection.

**Windows · macOS (Apple Silicon) · Local-first · In development**

![Status](https://img.shields.io/badge/status-early%20alpha-5c9fff) ![Version](https://img.shields.io/badge/version-0.1.0-78b7fa) ![Framework](https://img.shields.io/badge/Tauri-2-4bb9ba)

</div>

> [!IMPORTANT]
> **Bring your own games, system firmware and BIOS.** Orbit is a launcher and management interface. **It does not include, distribute, download, or provide links to copyrighted game copies, ROMs, ISOs, commercial game updates, keys, firmware or BIOS files.** You are responsible for obtaining and using your own files lawfully. Orbit is not affiliated with Nintendo, Sony, Microsoft, or any emulator project. See [LEGAL.md](docs/LEGAL.md).

## What is Orbit?

Orbit brings your **Nintendo**, **PlayStation**, and **Xbox** libraries into one XMB-inspired home screen. It aims to make game browsing, emulator configuration, local mod organization, diagnostics, and controller navigation feel like a single coherent application rather than a collection of shortcuts. The interface uses animated orbital backgrounds, glass panels, and per-platform color accents.

The original project takes design inspiration from console interfaces, XOrA, and the general Frutiger Aero aesthetic, but is not a fork of or affiliated with those projects.

![Orbit visual design concept](docs/design-concept.png)

*Visual design concept approved during planning — not a screenshot of the current v0.1 desktop build.*

## Feature status

Orbit is being built in milestones. This table distinguishes what **v0.1 source currently implements** from what is **planned**. **Do not interpret planned items as working.**

| Feature | Status in v0.1.0 |
| --- | --- |
| Animated, space-themed Home with Nintendo / PlayStation / Xbox | ✅ Implemented |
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
| Keyboard navigation and webview Gamepad API input | 🧪 Early-stage; native SDL3 adapter planned |
| Automatic emulator downloads and installation | ⏳ Planned; currently links to official sites |
| Mod catalogue search, installation, updates, conflicts and presets | ⏳ Planned |
| Signed Orbit auto-updater / emulator update notifications | ⏳ Planned; release signing/feed not configured |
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

The initial release is **source-only**. Prebuilt installers have not yet been published or validated. Mac app signing and notarization are also not configured. **Source files were statically checked in the authoring environment, but npm dependencies and Rust were unavailable for a complete local compile. The first CI run and hands-on testing may reveal issues.**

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

**Important:** The clone address is the intended future public repository address. Until `blackrukh/Orbit` has been created and published, use the provided source ZIP instead of `git clone`.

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

Tauri creates platform-specific bundles under `src-tauri/target/release/bundle/` when its dependencies are installed and the build succeeds. **Build Windows binaries on Windows and macOS binaries on macOS.** A GitHub Actions workflow is included for both platforms, but CI has not yet run successfully in this repository.

## First run

Orbit's first launch wizard walks through:

1. Welcome and local-only/legal notice.
2. Choose an absolute path for the Orbit data directory.
3. Choose the console formats to scan.
4. Review emulator detection; connect executables in **Emulator Manager** if missing.
5. Choose your controller prompt style (DualSense is the default).
6. Choose a visual theme and enter Orbit.

To complete setup on the desktop build, the chosen data folder must be writable. You can preview the wizard later via **Settings → Library & Storage → First-run experience**.

## Orbit folder layout

Orbit creates these directories inside your chosen root:

```text
Orbit/
├── Nintendo/
│   ├── Wii/
│   │   └── Your Game Name/
│   ├── Wii U/
│   │   └── Your Game Name/
│   └── Switch/
│       └── Your Game Name/
├── PlayStation/
│   ├── PS2/
│   │   └── Your Game Name/
│   ├── PS3/
│   │   └── Your Game Name/
│   └── PS4/
│       └── Your Game Name/
├── Xbox/
│   └── Xbox 360/
│       └── Your Game Name/
├── Emulators/
├── Mods/
│   ├── Downloads/
│   └── Backups/
├── Artwork/
│   ├── Covers/
│   ├── Backgrounds/
│   └── Custom/
├── Saves/
├── Backups/
├── Themes/
└── Data/
    ├── state.json
    ├── Logs/events.jsonl
    └── Diagnostics/
```

Some emulators use their own configuration, save-data, and install directories. Orbit does not relocate these without an emulator-specific integration. **Do not assume copying your Orbit directory makes all your emulator installs portable.**

Place compatible games under the appropriate folder and select **Scan library** from the library toolbar, or manually add a single file using **Add game**. Manually registered games stay in their original location. Orbit does not modify your game files when adding them to the library.

## How to play

- From **Home**, choose Nintendo, PlayStation, or Xbox.
- Click a game cover or press **Enter / Cross** to start it using its configured emulator.
- Select **Details** or press **F1 / Options** to open a game's details page.
- From Details, adjust a compatible emulator selection, import custom cover art, toggle favourite or visit **Mods & Patches**.
- **Esc / Circle** navigates back.
- In **Emulator Manager**, locate existing emulator executables. Custom tools can use `{game}` in their launch arguments to substitute the selected game's absolute path (passed safely as a process argument, not a shell command).

Gamepad support in the initial release uses the embedded webview Gamepad API; it may not detect every controller or button on every operating system. **Mouse and keyboard are always available.** Native SDL3 input is in the roadmap.

## Mod Hub: important limitations

The v0.1 Mod Hub is an **inventory** for local packages. Imported files are copied under `Mods/Downloads/<game-id>/` and recorded as **stored only**. They are **not automatically extracted, installed, enabled, patched, or executed**. We are deliberately implementing validated per-emulator adapters before permitting one-click deployment. External source buttons navigate to third-party sites and do not install anything.

When installing mods manually, use a trusted source, scan downloads, inspect archives, and keep backups of game and save data. Never run arbitrary untrusted scripts.

## Diagnostics / reporting an issue

Orbit writes local diagnostic events under your chosen `Data/Logs` directory. The app also has **Diagnostics → Run health check** and **Export report**. The exported JSON report contains operational status and a bounded history of errors; home and Orbit root paths are redacted where possible.

**Before sharing a report**, open it and check for anything personal: a third-party executable's errors may contain sensitive information. Orbit does not upload reports automatically.

Report reproducible issues with your OS, Orbit version, emulator name/version, reproduction steps, and a **reviewed** sanitized diagnostic export. Do not share copyrighted game images, keys, BIOS, firmware, account credentials, or personal paths.

## Updates

- **Orbit itself:** planned signed auto-update on launch. Not enabled in v0.1 because update signing credentials and a release feed have not been provisioned.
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

## Credits

- **Project creator / maintainer:** [@blackrukh](https://github.com/blackrukh).
- **Development assistance:** OpenAI ChatGPT for initial scaffolding and documentation.
- **Tauri**, **Rust**, **React**, **TypeScript**, **Vite**, and **Lucide** — application tools and libraries; their respective licenses apply.
- **Inspiration:** PlayStation-style XMB navigation, [XOrA](https://github.com/aandujar98/xora), Frutiger Aero aesthetics, and mod-manager design ideas from community projects including Lichii. These are **inspirations**, not dependencies or affiliations.
- **Emulators / tools:** Dolphin, Cemu, PCSX2, RPCS3, shadPS4, Xenia/Xenia Canary, XeniOS and third-party Switch tooling are independently developed by their respective contributors. Orbit does not contain their binaries or source code. Check each project's website and license before using or redistributing it.
- **Orbit-specific artwork:** the ringed-planet logo and background elements are original project assets created for this prototype; game covers shown in browser preview are abstract placeholders.

## License and contributor policy

**Source available; all rights reserved at this stage.** Making this repository public does not automatically give permission to copy, modify, or redistribute its original source or artwork. See [LICENSE.md](LICENSE.md). Third-party components retain their own licenses.

External contributions are **not currently being accepted** while the architecture is being established. Issues and feedback are welcome once the public repository is available.

---

<div align="center"><strong>◉ ORBIT</strong><br/>Built for your collection. Bring your own universe.</div>
