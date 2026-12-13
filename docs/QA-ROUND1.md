# Orbit controller and visual QA — first repair pass

This pass responds to the issues observed in the installed PR #17 preview. It is **not** a new release and does **not** imply the seven reference screens are 1:1 complete.

## Changed in this pass

- Shoulder buttons switch only the five top-level tabs, independent of the currently focused Library console. Console choices remain on the D-pad / left stick.
- Controller navigation has explicit entry from top tabs to the Library console list and from console list to game cases, with real, visible dropdown option lists and Back-to-dismiss behavior.
- The console scene moves slowly, the water shimmers and the planet glow breathes. All effects respect reduced-motion preferences.
- Orbit now synthesizes its own very quiet ambient pad and short navigation cues after an input gesture. Settings > Audio contains independent toggles.
- The Home screen is constrained to one viewport instead of scrolling as a page. Long cover shelves, settings lists and detail panels retain their *internal* scroll regions.
- Add Game close button is fixed in the top-right, separate from the Add Game icon.
- New local per-game session history and more detailed, compact Statistics UI. On emulator-process exit the native backend saves the session and sends a frontend refresh event.
- Missing cover artwork is looked up from Libretro's community thumbnail service, matched by game title + console, cached locally, and never overrides manually supplied artwork. A game with no matching community cover continues to display Orbit's placeholder. Network access is required for the first match.
- The Windows CI build can compile the updater *public* verification key from the GitHub repository variable, when configured. No private signing key is used for PR builds.

## Checks performed locally

- Node: pure console order test, top-tab shoulder regression tests, React boot hook guard: passed.
- TypeScript syntax/parser and UI contract assertions (controller, popup, stats, artwork command, reduced motion): passed.
- Headless Chromium exercising **the actual controller-navigation implementation** with a mock standard Gamepad: starting focus, D-pad down into sidebar, right into cases, L1/R1 tab actions, D-pad inside dropdown, and B dispatch: passed.
- Headless Chromium layout test using the actual CSS for Home at 1920x1080, 1672x941, 1536x960, 1280x720, and 1024x768: no body scroll, home content and prompts remained within the viewport.
- Add Game X vs + icon overlap checked using the actual CSS at six resolutions from 1920x1080 to 800x600: none.
- `git diff --check`: passed.

## Still required before merging or releasing

- **Actual Windows and macOS CI**, including TypeScript type checking and Rust tests, because this local environment cannot install NPM dependencies or run Rust toolchains. Both CI checks must be green on the *new* commit, not just on PR #17's previous commit.
- **True in-game Orbit embedding / quick-menu overlay**: existing emulators still create native child-process windows. Reparenting or compositing unrelated emulator windows inside Tauri/WebView2 requires a separate Windows native integration with platform-specific focus, resizing, fullscreen, GPU/renderer and controller tests. Do not claim that showing an in-app overlay around an external window would satisfy this.
- Real interactive Windows tests on physical gamepad(s), emulator launches/exits and auto artwork network/cache behavior. Browser and static tests don't replace these.
- Manual side-by-side screenshot comparison against each approved mockup and screen-specific final polishing. The seven mockups are still the visual acceptance target.
- Some titles have no matching covers in the community database; built-in locally bundled artwork for every commercial game is neither included nor promised.

Do not mark this PR ready for merge or release solely on this report.
