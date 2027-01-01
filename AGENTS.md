# Daive

UI work: read `packages/ui/AGENTS.md` first.

## Packages

- CI: one job per changed package, plus its dependents. `pnpm affected` lists them
- uses another package: declare it in `package.json`, import by name, never by path
- scripts CI runs, if present: `lint` `typecheck` `test` `build` `test:browser`

## Commits

Commitizen: `type(scope): message`

- type: `feat` `fix` `docs` `style` `refactor` `perf` `test` `build` `ci` `chore` `revert`
- scope: package (`ui`, `sdk`), `repo` for root
- message: English, imperative, lowercase, no final period, max 72 chars with prefix
- breaking: `type(scope)!: message`
- body: only if why not obvious
- one commit = one change
- before: `pnpm check` green; `ui` touched: `pnpm test:stories` green too

Example: `fix(ui): keep focus when sheet closes`
