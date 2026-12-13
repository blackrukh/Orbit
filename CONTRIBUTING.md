# Contributing to Orbit

Orbit is currently **public source, all rights reserved**, and is **not accepting external code contributions or pull requests**. Please don't assume the code, branding, or artwork may be redistributed. Bug reports and feedback are welcome.

## Development team and responsibilities

- **[@blackrukh](https://github.com/blackrukh)** — project owner, maintainer, bug fixes, review and releases.
- **[@orbit-dev](https://github.com/orbit-dev)** — feature work, new functionality, integration and UI development (subject to GitHub collaborator access).

GitHub's **Contributors** view is populated from actual commits; these role descriptions do not add or replace contributor attribution. Commits should use the real author's identity.

## Branching and pull requests

- `main` is the stable/release branch. Changes are reviewed through pull requests when branch protection is enabled.
- `develop` is the integration branch for completed changes.
- `feature/<topic>` branches are for new features, generally maintained by @orbit-dev; open PRs to `develop`.
- `fix/<topic>` branches are for bugs and maintenance, generally handled by @blackrukh; open PRs to `develop` or `main` for urgent release fixes.
- CI should pass on both Windows and macOS before merging to `main`. Avoid force pushes to `main`.

See [the branching guide](docs/BRANCHING.md) for suggested GitHub ruleset configuration.

## Bug reports

Include clear reproduction steps, expected/actual behaviour, OS, Orbit version and relevant emulator version. Attach a **reviewed and sanitized** diagnostics export if useful; never attach games, ROMs, keys, BIOS, firmware, credentials, or personal paths.

The license and contribution policy may be revisited in a later release.
