import { expect } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { Duration, Elapsed, RelativeTime } from "../../src/index.ts"
import { DAY, HOUR, MINUTE, NOW } from "../support/args.ts"
import { Specimens } from "../support/Hold.tsx"

const meta = preview.meta({
  title: "Data display/Time",
  component: RelativeTime,
  subcomponents: { Duration, Elapsed },
  args: { at: NOW - 3 * MINUTE },
})

/** How long ago, kept up to date; the exact date is in its tooltip. */
export const Relative = meta.story({})
export const RelativeSteps = meta.story({
  render: () => (
    <div className="flex flex-col gap-1 text-body">
      {[10_000, 3 * MINUTE, 3 * HOUR, 30 * HOUR, 4 * DAY, 40 * DAY].map((ago) => (
        <RelativeTime key={ago} at={NOW - ago} />
      ))}
    </div>
  ),
})
export const Durations = meta.story({
  render: () => (
    <div className="flex gap-4 text-body">
      <Duration ms={2_400} />
      <Duration ms={72_000} />
      <Duration ms={3 * HOUR + 5 * MINUTE} />
    </div>
  ),
})

Durations.test("keeps two units at most", async ({ canvas }) => {
  await expect(canvas.getByText("1m 12s")).toBeVisible()
})

export const ElapsedTime = meta.story({
  render: () => (
    <Specimens
      items={[
        ["Counting", <Elapsed key="a" from={NOW - 72_000} />],
        ["Frozen, the connection lost", <Elapsed key="b" from={NOW - 72_000} frozen />],
        ["Ended", <Elapsed key="c" from={NOW - 72_000} until={NOW + 112_000} />],
      ]}
    />
  ),
})
