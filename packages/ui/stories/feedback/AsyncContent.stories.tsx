import { expect, fn } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { AsyncContent, Card, EmptyState, Loadable, Row, SkeletonRow } from "../../src/index.ts"
import { MINUTE, NOW } from "../support/args.ts"

const ROWS = ["fix-login-redirect", "docs-api", "review-web"] as const

const meta = preview.meta({
  title: "Feedback/AsyncContent",
  component: AsyncContent<ReadonlyArray<string>>,
  args: {
    state: Loadable.ready(ROWS),
    errorTitle: "The list did not load",
    onRetry: fn(),
    isEmpty: (rows) => rows.length === 0,
    empty: <EmptyState title="Nothing here yet" />,
    skeleton: (
      <Card padding="none">
        <SkeletonRow />
        <SkeletonRow />
      </Card>
    ),
    children: (rows) => (
      <Card padding="none">
        {rows.map((name) => (
          <Row key={name} title={name} />
        ))}
      </Card>
    ),
  },
  parameters: { controls: { exclude: ["state", "children", "skeleton", "empty", "isEmpty"] } },
})

/** What a page reads, in each of its states: one component, so that none is forgotten. */
export const Ready = meta.story({})
export const Loading = meta.story({ args: { state: Loadable.loading } })
export const Empty = meta.story({ args: { state: Loadable.ready([]) } })
export const Failed = meta.story({
  args: { state: Loadable.failed("The server does not answer.") },
})

Failed.test("offers to try again", async ({ canvas, args, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: /again|retry/i }))
  await expect(args.onRetry).toHaveBeenCalledOnce()
})

/** It failed after it had worked: what was read stays, and says from when. */
export const Stale = meta.story({
  args: {
    state: Loadable.failed("The server does not answer.", { value: ROWS, at: NOW - 12 * MINUTE }),
  },
})

Stale.test("keeps what was read", async ({ canvas }) => {
  await expect(canvas.getByText("docs-api")).toBeVisible()
})
