## [0.4.0] — Controller shell preview (unreleased)
- Redesigned Home and Library around large, horizontally navigable console shelves.
- Right stick scrolls download approvals, long setup content, and game shelves.
- First-launch fullscreen with persisted Fullscreen / Borderless fullscreen / Windowed settings.
- Improved first-run setup guidance and optional emulator installation stage.
- Kept emulator/game features and existing local data intact.
- **Known limitation:** external emulators still render in their own operating-system windows. A true in-game Orbit overlay and session handoff requires native integration and remains unimplemented. Do not advertise same-window play yet.

## [0.3.0] — unreleased (development)

- Added controller-navigable Orbit Update Center with signed Windows release discovery, confirmation and in-app NSIS installation (requires repository signing setup; v0.3.0 is installed manually once).
- Official Dolphin release metadata now uses the upstream updater API instead of the 403-blocked website HTML.
- Added safe 7z extraction and an explicit Finish setup flow for archives downloaded by older builds; "Ready" now means a detected, configured emulator executable.
- Revised controller selection to use a gliding, softly illuminated active item rather than large desktop-style rectangular focus rings; retained accessible keyboard focus.
- Added a slowly moving nebula, translucent Aero lighting, and reduced-motion support.
- Retained a single EXE custom asset for Windows GitHub Releases. Signed metadata is published separately without adding installer downloads.

# Changelog

## [0.2.1-alpha] — Startup verification and direct NSIS EXE releases

- New boot smoke test exercises the loading-to-UI transition to catch React hook-order crashes.
- Version displayed on fatal error screens to distinguish an older installed build from the latest one.
- Windows GitHub Releases now distribute a single NSIS `.exe` directly, without a ZIP wrapper.


## [0.2.0-alpha] — Controller-first redesign and in-app emulator packages (development)

### Added
- Full-window original space atmosphere art and more cinematic XMB-inspired Home, library carousel and game detail layouts.
- Nintendo red, PlayStation electric blue and Xbox green accents.
- Shared directional focus across first-run setup, modals, Home, library, emulator management, settings and diagnostics: DualSense and standard Gamepad API controllers (D-pad, stick, confirm, back, Options, shoulder buttons), plus keyboard.
- Emulator selection and official package downloads from the setup wizard and Emulator Manager, with explicit approval and progress indicators.
- Rust backend official-source allowlist, download safety limits, optional published SHA-256 checking, ZIP extraction validation, versioned install folders and diagnostic logging.
- Downloaded package state in the library database, including manual follow-up for 7z/DMG packages.

### Limitations
- This version has not yet passed Windows/macOS CI or real-device controller smoke tests.
- Archives other than ZIP are downloaded, not installed automatically. Native Switch tools are not integrated.
- Official upstream feeds can change, and some release assets may not be compatible with the user's operating system.
- No emulator, game, BIOS, firmware or keys are bundled in the Orbit installer.

## [0.1.0] — Initial source foundation

### Added
- Native Tauri/Rust desktop backend and React/TypeScript interface.
- Space-themed animated first-run wizard and game libraries.
- Nintendo, PlayStation and Xbox combined family libraries.
- Initial game scanning, local artwork, favourites and playback launcher.
- Emulator detection, path configuration and custom executable support.
- Local-only mod inventory with safe import (not installation).
- Health checks, structured diagnostic events and export.
- Public project documentation, legal policy and Windows/macOS CI scaffolding.

### Not available yet
- Signed installers, official auto-updates, emulator auto-installation, searchable mod installation, save sync and native controller adapter.

> This is a source prototype. Builds and real-emulator functionality still require Windows and macOS validation.
