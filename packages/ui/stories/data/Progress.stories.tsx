import { expect } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import {
  Meter,
  NumberTicker,
  ProgressBar,
  Ring,
  SegmentedProgress,
  Slider,
} from "../../src/index.ts"
import { Hold, Specimens } from "../support/Hold.tsx"

const meta = preview.meta({
  title: "Data display/Progress",
  component: ProgressBar,
  subcomponents: { SegmentedProgress, Ring, Meter },
  args: { value: 3, max: 5, label: "3 of 5 steps done" },
  decorators: [
    (Story) => (
      <div className="max-w-md">
        <Story />
      </div>
    ),
  ],
})

export const Bar = meta.story({})

Bar.test("says how far it is", async ({ canvas }) => {
  const bar = canvas.getByRole("progressbar", { name: "3 of 5 steps done" })
  await expect(bar).toHaveAttribute("aria-valuenow", "3")
})

export const Waiting = meta.story({ args: { tone: "waiting" } })

/** One segment per step, in its own tone. */
export const Segments = meta.story({
  render: () => (
    <SegmentedProgress
      segments={["success", "success", "danger", "working", "neutral"]}
      done={3}
      label="3 of 5 steps done"
    />
  ),
})

export const Rings = meta.story({
  tags: ["new"],
  render: () => (
    <Hold initial={0.64}>
      {(share, set) => (
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-4">
            <Ring share={share} label={`${Math.round(share * 100)} % used`} className="size-20">
              <span className="text-title tabular-nums">
                <NumberTicker value={Math.round(share * 100)} />
              </span>
            </Ring>
            <Ring share={0.3} tone="success" label="30 %" className="size-10" />
            <Ring share={0.82} tone="warning" label="82 %" className="size-6" />
            <Ring share={0.97} tone="danger" label="97 %" className="size-4" />
          </div>
          <Slider
            aria-label="Share"
            value={Math.round(share * 100)}
            onChange={(next) => set(Number(next) / 100)}
          />
        </div>
      )}
    </Hold>
  ),
})

/** A budget being used: it warns, then alarms. */
export const Meters = meta.story({
  tags: ["new"],
  render: () => (
    <Specimens
      column
      items={[
        ["Fine", 42],
        ["Warns from 75 %", 78],
        ["Alarms from 90 %", 96],
      ].map(([name, value]) => [
        String(name),
        <Meter
          key={name}
          className="w-full"
          label="Weekly limit"
          value={Number(value)}
          max={100}
          valueText={`${value} %`}
          warnAt={0.75}
          dangerAt={0.9}
          hint="Starts again on Monday"
        />,
      ])}
    />
  ),
})
