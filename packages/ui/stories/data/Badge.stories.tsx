import { CircleCheck, CircleDashed, CircleX, Hand, OctagonPause } from "lucide-react"
import { Fragment } from "react"
import { expect } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import {
  Badge,
  CountBadge,
  DaiveLoader,
  Pill,
  StatusBadge,
  StatusDot,
  UnreadChip,
} from "../../src/index.ts"
import { iconArg } from "../support/args.ts"
import { Specimens } from "../support/Hold.tsx"

const TONES = ["neutral", "working", "waiting", "warning", "success", "danger", "info"] as const

const meta = preview.meta({
  title: "Data display/Badge",
  component: Badge,
  subcomponents: { StatusBadge, CountBadge, StatusDot, Pill, UnreadChip },
  args: { children: "Draft" },
  argTypes: { icon: iconArg },
})

export const Default = meta.story({})

/** Seven tones and the accent, in three weights. A tone says a state, never a category. */
export const Tones = meta.story({
  render: () => (
    <Specimens
      column
      items={(["soft", "outline", "solid"] as const).map((variant) => [
        variant,
        <Fragment key={variant}>
          {[...TONES, "accent" as const].map((tone) => (
            <Badge key={tone} tone={tone} variant={variant}>
              {tone}
            </Badge>
          ))}
        </Fragment>,
      ])}
    />
  ),
})

/** A state in a word and an icon: never by its color alone. */
export const Status = meta.story({
  render: () => (
    <div className="flex flex-wrap items-center gap-4">
      <StatusBadge tone="neutral" icon={CircleDashed} label="New" />
      <StatusBadge tone="working" icon={DaiveLoader} label="Working" spinning />
      <StatusBadge tone="waiting" icon={Hand} label="Waits for me" />
      <StatusBadge tone="success" icon={CircleCheck} label="Done" />
      <StatusBadge tone="danger" icon={CircleX} label="Failed" />
      <StatusBadge tone="waiting" icon={OctagonPause} label="Held" hint="Over the limit" />
      <StatusBadge tone="danger" icon={CircleX} label="Failed" iconOnly />
    </div>
  ),
})

export const Counts = meta.story({
  render: () => (
    <div className="flex flex-wrap items-center gap-4">
      <CountBadge count={3} label="3 in the list" />
      <CountBadge count={3} tone="accent" label="3 new" />
      <CountBadge count={12} tone="waiting" label="12 wait for me" />
      <CountBadge count={240} tone="danger" label="240 failed" />
      <Pill>12</Pill>
      <UnreadChip label="New" hint="Since my last visit" />
    </div>
  ),
})

Counts.test("caps what it shows, not what it says", async ({ canvas }) => {
  await expect(canvas.getByText("99+")).toBeVisible()
  await expect(canvas.getByText("240 failed")).toBeInTheDocument()
})

export const Dots = meta.story({
  render: () => (
    <div className="flex items-center gap-4">
      {TONES.map((tone) => (
        <StatusDot key={tone} tone={tone} label={tone} />
      ))}
      <StatusDot tone="working" label="Working" pulse />
    </div>
  ),
})
