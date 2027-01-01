import { Sparkles } from "lucide-react"
import { useState } from "react"
import { expect, waitFor } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import {
  Aurora,
  Button,
  Card,
  DrawnCheck,
  NumberTicker,
  PulseDot,
  Reveal,
  ShinyText,
  SpotlightCard,
} from "../../src/index.ts"

const meta = preview.meta({
  title: "Effects/Effects",
  component: NumberTicker,
  subcomponents: { Aurora, SpotlightCard, ShinyText, Reveal, DrawnCheck, PulseDot },
  tags: ["new"],
  parameters: { controls: { disable: true } },
  args: { value: 128 },
})

/** A number that rolls to its new value. Without motion, it just changes. */
export const Ticker = meta.story({
  render: function Ticker() {
    const [value, setValue] = useState(128)
    return (
      <div className="flex items-center gap-4">
        <span className="text-display tabular-nums">
          <NumberTicker value={value} />
        </span>
        <Button onClick={() => setValue((before) => before + 873)}>Add 873</Button>
      </div>
    )
  },
})

Ticker.test("ends on the value", async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Add 873" }))
  await waitFor(() => expect(canvas.getAllByText(/1[,\s]?001/)[0]).toBeVisible())
})

/** A light behind what opens an app: one per screen, never behind a long text. */
export const Northern = meta.story({
  render: () => (
    <div className="flex flex-col gap-4">
      {(["soft", "strong"] as const).map((intensity) => (
        <Aurora
          key={intensity}
          intensity={intensity}
          className="rounded-2xl border border-default p-12 text-center"
        >
          <h2 className="text-display">What do we work on?</h2>
          <p className="text-body text-secondary">{`Intensity ${intensity}`}</p>
        </Aurora>
      ))}
    </div>
  ),
})
/** The light follows the pointer. */
export const Spotlight = meta.story({
  render: () => (
    <div className="grid max-w-3xl gap-4 sm:grid-cols-3">
      {["Review a change", "Write the tests", "Plan the week"].map((title) => (
        <SpotlightCard key={title} href={`#${title}`}>
          <Sparkles aria-hidden className="mb-3 size-5 text-accent" />
          <p className="text-heading">{title}</p>
          <p className="text-small text-secondary">From what is in the project.</p>
        </SpotlightCard>
      ))}
    </div>
  ),
})
/** At work, in words. */
export const Shine = meta.story({
  render: () => (
    <div className="flex flex-col gap-2 text-body">
      <ShinyText>Reading the code</ShinyText>
      <ShinyText active={false}>Read 12 files</ShinyText>
    </div>
  ),
})
/** Things that arrive one after the other. */
export const Arrive = meta.story({
  render: function Arrive() {
    const [round, setRound] = useState(0)
    return (
      <div className="flex flex-col items-start gap-4">
        <Button onClick={() => setRound((before) => before + 1)}>Again</Button>
        <Reveal key={round} stagger className="grid grid-cols-3 gap-3">
          {["One", "Two", "Three", "Four", "Five", "Six"].map((name) => (
            <Card key={name}>{name}</Card>
          ))}
        </Reveal>
      </div>
    )
  },
})
export const CheckAndPulse = meta.story({
  render: function CheckAndPulse() {
    const [round, setRound] = useState(0)
    return (
      <div className="flex items-center gap-6">
        <DrawnCheck key={round} label="Done" className="size-10 text-success-dot" />
        <Button onClick={() => setRound((before) => before + 1)}>Draw it again</Button>
        <PulseDot tone="working" />
        <PulseDot tone="waiting" />
        <PulseDot tone="success" />
      </div>
    )
  },
})

/** Taller than the window, it shows as soon as its top comes in. */
export const ArriveTall = meta.story({
  render: () => (
    <section
      data-testid="scroller"
      aria-label="A page"
      // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrolled region the keys must reach.
      tabIndex={0}
      className="h-64 overflow-y-auto rounded-lg border border-default"
    >
      <div className="h-72 p-4 text-small text-secondary">Scroll down</div>
      <Reveal>
        <div className="h-[6000px] bg-selected p-4">A long page</div>
      </Reveal>
    </section>
  ),
})

ArriveTall.test("shows", async ({ canvas }) => {
  canvas.getByTestId("scroller").scrollTop = 200
  await waitFor(() =>
    expect(canvas.getByText("A long page").parentElement).toHaveAttribute("data-seen"),
  )
})
