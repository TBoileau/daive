# Daive

UI work: read `packages/ui/AGENTS.md` first.

## Packages

- CI: one job per changed package, plus its dependents. `pnpm affected` lists them
- uses another package: declare it in `package.json`, import by name, never by path
- scripts CI runs, if present: `lint` `typecheck` `test` `build` `test:browser`

## Code

- layers, lint enforces: `src/shared` both sides, `src/server` Node, `src/web` page
- plugin, in `plugins`: copy `packages/core/src/testing/notes`. Domain plugin owns contract, connector fills it
- domain plugin: `makeMirror` reads sources, `Actions` and `Events` open it to agents and scripts
- thing to cite as `@prefix/id`: store and what runs give theirs, `serveReferences` for the rest
- thing a space can be about: `serveSubjects`. Same thing in another store: `url` and `links` of item
- thing waiting for person: `Waiting.show`, `asks` when answer can be given anywhere
- piece of interface shown elsewhere too: `templates` of `definePlugin`, drawn in `TemplateBox`. Store and what runs give theirs
- connector, in `connectors`: copy `connectors/linear`. `defineConnector`, `makeConnection`, `makeSend`, `defineWebConnector`. Tests and demos run on its `./fake`, never on real service
- what person may choose: a setting of plugin (`settings`), kind `secret` for what page must never read
- token or secret: `Credentials`, which is keychain of computer. Never `Documents`. Tests and demos: `makeFileVault`
- rule or address both sides need: once, in `src/shared`
- Effect: service = `Context.Service` + layer, function = `Effect.fn("name")`, outside data = Schema, error shown to person = `Failure`
- React: server data = `useLoadable`, change = `useRun`. No fetch in `useEffect`
- words: `defineMessages`, checked by `copyIssues`
- comment: why, never what

## Commits

Commitizen: `type(scope): message`

- type: `feat` `fix` `docs` `style` `refactor` `perf` `test` `build` `ci` `chore` `revert`
- scope: package (`ui`, `plugin-issues`), `repo` for root
- message: English, imperative, lowercase, no final period, max 72 chars with prefix
- breaking: `type(scope)!: message`
- body: only if why not obvious
- one commit = one change
- before: `pnpm check` green; `ui` touched: `pnpm test:stories` green too

Example: `fix(ui): keep focus when sheet closes`
