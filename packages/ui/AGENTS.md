# @daive/ui

Agnostic React kit. Any screen: build from it.

## Use

- Import: `@daive/ui`, `@daive/ui/content` (`Markdown`), `@daive/ui/types`, `@daive/ui/theme.css`
- Root: `I18nProvider` (required, hooks throw without), `TooltipProvider`, one `Toaster`. Copy setup: `.storybook/preview.tsx`
- Find component: `src/index.ts`. Usage: `stories/<family>/<Name>.stories.tsx`. Whole screens: `stories/patterns/`
- Style: theme tokens only (`bg-surface`, `text-secondary`), from `src/theme.css`
- `className` overrides: `!` suffix (`rounded-full!`). Classes joined, not merged
- Blocked control: `disabledReason`, not bare `disabled`
- Loading, empty, failed: `AsyncContent`

## Missing component

Add here, not in consumer. Steps: `stories/start/Contributing.mdx`.

- Props in, events out. No fetch, store, router
- No import from `@daive/*` or `effect`
- Text in `src/messages.ts`
- Story per state, test per interaction
- Done: `pnpm check` + `pnpm test:stories` green, light and `DAIVE_THEME=dark`
