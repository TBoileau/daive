# @daive/ui

The interface of Daive as a kit: theme, components, layouts and effects. It imports nothing from
Daive, nor from Effect: the core, the SDK, the plugins and the connectors can all use it.

| Entry                 | What it gives                                                        |
| --------------------- | -------------------------------------------------------------------- |
| `@daive/ui`           | The components, and the models they share (`moveCard`, `rankOptions`) |
| `@daive/ui/content`   | `Markdown`, kept apart for its weight                                |
| `@daive/ui/types`     | The types alone                                                      |
| `@daive/ui/i18n`      | The engine of translated words; `/i18n/react` for its provider       |
| `@daive/ui/theme.css` | The Tailwind 4 theme, light and dark                                 |

## Work on it

From the root of the repository:

```bash
pnpm storybook        # http://127.0.0.1:6006
pnpm test:stories     # every story in Chromium: it renders, its test passes, axe finds nothing
pnpm test             # unit tests of every package
pnpm check            # lint, types and unit tests
```

- `DAIVE_THEME=dark pnpm test:stories` runs them in the dark theme.
- The stories need a Chromium: `pnpm --filter @daive/ui exec playwright install chromium`, or the path of one already
  there in `DAIVE_CHROMIUM`.
- If Corepack refuses pnpm's signature, update it (`npm install -g corepack@latest`), or put
  `npx -y pnpm@11.9.0` in place of `pnpm`.

## Decisions

- **`sdk` depends on `ui`, never the other way.** The SDK adds the Effect schemas of the contracts
  (`@daive/sdk/contracts/ui`) over the kit's plain types.
- **Sessions, runs and targets are not here.** They are Daive's own: their screens will be made with
  the kit. `AppShell`, `Sidebar` and the conversation are given props, and know no router and no
  store.
- **Every exported component has a story**: a unit test fails otherwise, and another fails if the
  kit imports anything of Daive.
- **Less motion** is a person's choice: every effect stops or becomes a plain change.
