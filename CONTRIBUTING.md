# Contributing to Orbit

Orbit is currently **public source, all rights reserved**, and is **not accepting external code contributions or pull requests**. Please don't assume the code, branding, or artwork may be redistributed. Bug reports and feedback are welcome.

## Project maintenance

**[@blackrukh](https://github.com/blackrukh)** is the sole project developer and maintainer, responsible for features, fixes, testing and releases. External code contributions are not currently accepted. GitHub automatically attributes past commits based on their recorded authors; the repository does not rewrite history to change that record.

## Branching and pull requests

- `main` is the stable/release branch. Changes are reviewed through pull requests when branch protection is enabled.
- `develop` is the integration branch for completed changes.
- `feature/<topic>` branches are for new features, maintained by @blackrukh; open PRs to `develop`.
- `fix/<topic>` branches are for bugs and maintenance, handled by @blackrukh; open PRs to `develop` or `main` for urgent release fixes.
- CI should pass on both Windows and macOS before merging to `main`. Avoid force pushes to `main`.

See [the branching guide](docs/BRANCHING.md) for suggested GitHub ruleset configuration.

## Bug reports

Include clear reproduction steps, expected/actual behaviour, OS, Orbit version and relevant emulator version. Attach a **reviewed and sanitized** diagnostics export if useful; never attach games, ROMs, keys, BIOS, firmware, credentials, or personal paths.

The license and contribution policy may be revisited in a later release.
