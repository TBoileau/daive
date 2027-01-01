# Daive

UI work: read `packages/ui/AGENTS.md` first.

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
