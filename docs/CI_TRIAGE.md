# CI triage — 13 December 2026

This records the failures observed on the initial GitHub upload. The fixes in `fix/ci-and-docs` are **not verified on GitHub Actions** until the branch is pushed and a fresh run passes.

## Baseline build failure

- Initial workflow: [Build Orbit — main](https://github.com/blackrukh/Orbit/actions/runs/49072451276).
- Both **Windows x64** and **macOS Apple Silicon** installed npm dependencies but failed at `npm run build`.
- Compiler output: `vite.config.ts(3,227): error TS2580: Cannot find name 'process'`.
- Cause: the frontend `tsconfig.json` does not include Node ambient type definitions, while the Vite config used `process.env`.
- Proposed correction: use an `es2020` build baseline without referencing `process` in the TypeScript-checked config. No build flags or arbitrary Node types need to be injected.
- **Verification still required:** rerun GitHub CI, then Rust tests and native bundling. The initial failure blocked those stages; they may expose further errors.

## Open Dependabot pull requests

At the time of review, Dependabot had opened six PRs against `main`: [#1](https://github.com/blackrukh/Orbit/pull/1) base64, [#2](https://github.com/blackrukh/Orbit/pull/2) dirs, [#3](https://github.com/blackrukh/Orbit/pull/3) Vite React plugin, [#4](https://github.com/blackrukh/Orbit/pull/4) walkdir, [#5](https://github.com/blackrukh/Orbit/pull/5) lucide-react, and [#6](https://github.com/blackrukh/Orbit/pull/6) Vite.

- PRs other than #6 fail the same baseline TypeScript build at least on some runners; **this doesn't prove the dependency upgrade itself is bad**.
- **PR #6 has an additional, independently confirmed incompatibility:** npm cannot resolve `vite@8.4.2` with existing `@vitejs/plugin-react@4.7.0` (peer range covers Vite 4–7). It needs a coordinated plugin upgrade, or deferral of Vite 8. Avoid `--force` and `--legacy-peer-deps` as a workaround.
- Do **not** merge breaking major-version bumps until their compatibility and new CI results have been reviewed.

## Recommended review sequence

1. Push `fix/ci-and-docs` and open a PR to `main` (or `develop` once initialized).
2. Check fresh Windows/macOS checks. Fix any Rust/Cargo or bundling failures surfaced after TypeScript succeeds.
3. After baseline CI is green, rebase or refresh Dependabot PRs and review each on its merits.
4. Protect `main` with required status checks once check names are available and reliable.
