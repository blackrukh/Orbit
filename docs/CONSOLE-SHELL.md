# Orbit Console Shell — design and technical constraints

The target experience is a console home screen, not a pointer-first desktop window.
A player should navigate Home → Platform → Game → Play → Orbit quick menu → Resume or Exit without reaching for a mouse.

## Implemented in the v0.4 preview
- Horizontal console shelves, large selectable cover art, simpler Home and Library.
- Continuous right-stick scrolling of download consent and scrollable setup sections.
- Explicit controller button hints and skip-able emulator acquisition during setup.
- Native fullscreen launch with user-selectable borderless/maximized or windowed alternatives.
- Existing library management, update center, emulator features and saves are not removed.

## In-game shell: essential architectural work still required
Orbit currently starts each emulator as an external operating-system process. A Tauri HTML webview cannot itself render an arbitrary Dolphin/Cemu/PCSX2/RPCS3/shadPS4 or Xenia GPU swapchain inside the webview. Reparenting foreign HWND windows is fragile, particularly for fullscreen GPU surfaces, keyboard/controller focus, popup dialogs, and emulator updates. Do not claim external emulator windows have become part of Orbit.

For Windows, the supported approach should be a native **game session supervisor** with these responsibilities:
1. Launch the emulator with a per-emulator borderless/fullscreen adapter where supported and track child process lifetime.
2. Make the transition look like one fullscreen experience: no intermediate desktop or mouse dialogs; return to Orbit on game exit.
3. Provide a native topmost Orbit quick-menu surface and a configurable controller chord (avoid relying on the OS-reserved PlayStation / Xbox Guide key alone). Allow Resume, Exit game, return to Library, volume and display settings.
4. Provide a **fallback** when the emulator uses exclusive fullscreen or blocks external overlays: borderless windowed mode or an explicit return action. Never steal focus mid-game.
5. Test separately with Dolphin, Cemu, PCSX2, RPCS3, shadPS4, and Xenia on real Windows hardware. Overlay compatibility is emulator- and rendering-backend-specific.
6. Later add optional embedded/libretro-style native cores where technically and legally appropriate; do not download proprietary BIOS or games.

This overlay/supervisor is not implemented in the frontend changes in this branch. Keep the feature behind a capability check until tested.

## Navigation contract
- Left stick / D-pad: navigate semantic rows and panels.
- Right stick: smoothly scroll the active shelf/long list, including release approval.
- A / Cross: activate. B / Circle: back.
- L1/R1: switch libraries or main sections.
- Controller focus is a scale/lighting transition; mouse hover remains useful but is not the primary interaction.
- Test all modal workflows with the mouse physically unplugged.
