import preview from "../../.storybook/preview.tsx"
import { Card, DaiveLoader, Spinner, WorkingEdge } from "../../src/index.ts"

const meta = preview.meta({
  title: "Feedback/Spinner",
  component: Spinner,
  subcomponents: { WorkingEdge },
  args: { label: "Loading", size: 20 },
})

export const Default = meta.story({})
/** Nothing said: what it is beside says it. */
export const Unlabelled = meta.story({ args: { label: undefined } })
/** The mark itself, at work. */
export const Mascot = meta.story({
  render: () => (
    <span className="flex items-center gap-2 text-body text-working">
      <DaiveLoader aria-hidden className="size-8 animate-rock" />
      Working
    </span>
  ),
})
/** A whole card at work: a light runs along its edge. */
export const Edge = meta.story({
  render: () => (
    <Card className="relative h-28 w-72">
      <WorkingEdge />
      Running the tests
    </Card>
  ),
})
