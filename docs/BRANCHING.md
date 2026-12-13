# Orbit development and release branches

Orbit uses a simple branch workflow:

| Branch | Purpose | Responsible maintainer | Merge target |
| --- | --- | --- | --- |
| `main` | Stable, review-approved source | @blackrukh | — |
| `develop` | Integration branch, next release | @blackrukh & @orbit-dev | `main` after validation |
| `feature/<topic>` | New UI/features/emulator adapters | @orbit-dev | `develop` |
| `fix/<topic>` | Bugs, dependency repairs and maintenance | @blackrukh | `develop` (urgent hotfix: `main`) |

These are **working roles**, not automatic GitHub permissions. The `orbit-dev` account must be invited as a collaborator and accept the invitation before it can push to this repository.

## Pull-request rules

1. Open a PR against `develop` for normal features and fixes. Urgent hotfixes can target `main`.
2. Describe the change, risks, and how it was tested.
3. Require Windows and macOS CI checks for merges to `main` once the checks are functioning.
4. Have @blackrukh review changes for `main`; avoid direct pushes and force pushes there.
5. Merge `develop` to `main` only for a reviewed, tested release.

## Protecting `main` (GitHub web UI)

The repository owner should visit **Settings → Rules → Rulesets → New ruleset → New branch ruleset**, target the `main` branch, set the ruleset to **Active**, and enable:

- Require a pull request before merging (at least one approval if an independent reviewer is available).
- Require status checks to pass (`Build Windows x64` and `Build macOS Apple Silicon`, after they first report successfully and show selectable check names).
- Block force pushes and branch deletion.
- Require resolution of review conversations.

Also consider targeting `develop` with a lighter PR/checks ruleset. On some GitHub plans or repository configurations, ruleset enforcement options may vary.

**Note:** The GitHub repository **About** description/topics and repository rulesets are settings, not README content. They must be configured in the GitHub UI by an administrator when an integration does not grant repository administration access.
