# Orbit reference design lock (development acceptance criteria)

Orbit's seven approved visual targets are 1672 × 941 screenshots. **Do not call
Orbit's UI finished merely because the color scheme resembles them.** The
screenshots are the visual target for layout, spacing, layered glass, lighting,
typography, carousel proportions, and controller states. A screenshot of a real
running build at the same dimensions is needed for final visual sign-off.

## The mandatory seven screen states

1. **Home** — one centred, enlarged game cover; neighbouring covers recede;
   selected game's title, metadata and large Play action below the artwork;
   top navigation and small bottom button guide.
2. **Library / All Games** — **retain the approved flat cover shelves**:
   PlayStation, Xbox and Nintendo rows; left sidebar for All Games, PlayStation,
   Xbox, Nintendo, PC, Emulation, and Favorites. Selecting a game is possible by
   controller; All Games does NOT become 3D box cases.
3. **Library / platform-specific** — when a user chooses **PlayStation, Xbox,
   Nintendo, PC or Emulation from that sidebar**, the content changes to a
   reflective **3D game-case carousel**. Display the real game's console on the
   case header/spine (e.g. PS2, PS3, Wii, Xbox 360). The selected case is
   enlarged with a cyan glow. Below it is a full-width glass details panel:
   real artwork, title and available metadata, emulator selection, Play, game
   settings, artwork replacement and Add Game. **This is mandatory and distinct
   from state 2.** If there are no games, show an informative empty state.
4. **Settings** — exactly six easy-to-find categories: Display, Audio,
   Controllers, Storage, Appearance, System. Large focus targets and consistent
   glass card styling. Every submenu must be accessible without a mouse.
5. **Emulator Manager** — five prominent, horizontally navigable glass cards
   with actual installed/emulator availability, and actionable controls.
6. **First-run Setup** — immersive centred glass welcome screen; four phases
   displayed (Welcome, Essentials, Emulators, Finish) with underlying steps
   for game folders, systems, controller, appearance and optional downloads.
7. **Quick Menu** — translucent overlay with Resume, Orbit Home, Game Options,
   and Exit Game, appearing without needing mouse/window switching. A design
   preview alone does **not** satisfy native in-game integration.

## Controller invariants

- `A` / Cross confirms. `B` / Circle moves back one level (subsection →
  section → home).
- `L1/R1` cycle through **one fixed, documented order**. When the Library is
  open, the order is the sidebar category order. Other screens use the five
  top-level tabs. Every adjacent step must be reversible; never jump 1 → 3.
- Left stick / D-pad moves a clear selection. Right stick scrolls the actual
  content panel, including consent dialogs and long menus.
- Settings are reachable from any top-level page with shoulders; controller
  focus never silently leaves a modal.
- All UI buttons must meet minimum focus target sizes and have visible
  focus, hover and active states; respect reduced-motion accessibility.

## Asset and implementation rules

- Render labels/buttons/game data as **real accessible React elements**, not
  text baked into screenshot backgrounds.
- The background is a separate animated 2.5D visual asset. Artwork is loaded
  from the user's own library (or clearly fictional browser-preview art).
- Do not redistribute commercial game artwork as bundled application assets.
- Keep the Rust library, downloads, emulator configuration and signed-update
  backend; do not mistake a visual shell for a replacement backend.
- An external emulator window is NOT the desired long-term game-session UX.
  Native Windows window/session management and a true in-game quick overlay
  remain separate engineering deliverables, subject to OS/emulator limits.

## Acceptance checklist

For **each** approved state, test at 1672×941 and 1920×1080: screenshot
alignment, clipping/scrollability, keyboard access, Gamepad A/B/D-pad/sticks,
L1/R1 sequence, real-game empty/one/many cases, modal focus, reduced motion,
Windows WebView2 runtime, and macOS browser build. No release should be
labelled **visually 1:1** until a screenshot-by-screenshot comparison and
user sign-off. The current reference shell is an **implementation pass**, not
that sign-off.
