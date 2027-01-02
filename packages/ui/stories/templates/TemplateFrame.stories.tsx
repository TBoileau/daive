import { Gauge, ListTodo } from "lucide-react"
import { expect, fn } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import {
  Button,
  RelativeTime,
  TemplateFrame,
  TemplateGone,
  TemplateInAnswer,
} from "../../src/index.ts"
import { SampleFrame } from "./samples.tsx"

const onPin = fn()

const meta = preview.meta({
  title: "Templates/TemplateFrame",
  component: TemplateFrame<ReadonlyArray<string>>,
  tags: ["new"],
  args: {
    title: "List of issues",
    icon: ListTodo,
    state: { _tag: "Ready", value: ["Fix the cart", "Pay in three times"] },
    errorTitle: "The issues could not be read",
    isEmpty: (all: ReadonlyArray<string>) => all.length === 0,
    empty: "No issue waits",
    onRetry: fn(),
    href: "#issues",
    children: (all: ReadonlyArray<string>) => (
      <ul className="grid gap-2 @min-[24rem]/template:grid-cols-2">
        {all.map((one) => (
          <li key={one} className="text-body text-primary">
            {one}
          </li>
        ))}
      </ul>
    ),
  },
  parameters: { controls: { include: ["title", "count", "padding"] } },
  decorators: [
    (Story) => (
      <div className="h-64 max-w-xl">
        <Story />
      </div>
    ),
  ],
})

export const Default = meta.story({ args: { count: 2 } })
Default.test("leads to the page that shows the same", async ({ canvas }) => {
  await expect(canvas.getByRole("link", { name: "Open its page" })).toHaveAttribute(
    "href",
    "#issues",
  )
})

/** It stays; those that come and go have the same button, not pressed. */
export const Pinned = meta.story({ args: { pin: { pinned: true, onChange: onPin } } })
Pinned.test("is let go", async ({ canvas, userEvent }) => {
  const pin = canvas.getByRole("button", { name: "Keep it here" })
  await expect(pin).toHaveAttribute("aria-pressed", "true")
  await userEvent.click(pin)
  await expect(onPin).toHaveBeenCalledWith(false)
})

export const Loading = meta.story({ args: { state: { _tag: "Loading" } } })

export const Empty = meta.story({ args: { state: { _tag: "Ready", value: [] } } })
Empty.test("says so in a sentence", async ({ canvas }) => {
  await expect(canvas.getByText("No issue waits")).toBeVisible()
})

/** It stays in its frame: the rest of the page goes on. */
export const Failed = meta.story({
  args: { state: { _tag: "Failed", error: "Linear does not answer." } },
})
Failed.test("is asked for again", async ({ canvas, args, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: /retry/i }))
  await expect(args.onRetry).toHaveBeenCalled()
})

/** One of mine whose code is wrong does not take the page with it. */
export const Broken = meta.story({
  args: {
    children: () => {
      throw new Error("issue is undefined")
    },
  },
})
Broken.test("keeps its title", async ({ canvas }) => {
  await expect(canvas.getByRole("heading", { name: "List of issues" })).toBeVisible()
})

/** What it asks is under it. */
export const WithButtons = meta.story({
  args: {
    icon: Gauge,
    title: "Start Triage",
    footer: (
      <Button size="sm" variant="primary">
        Start
      </Button>
    ),
  },
})

export const Gone = meta.story({
  render: () => (
    <TemplateGone
      name="Live checks"
      reason="The plugin Pull Requests is off."
      actions={<Button size="sm">Remove</Button>}
    />
  ),
})
Gone.test("keeps its place, and says why", async ({ canvas }) => {
  await expect(canvas.getByText("The plugin Pull Requests is off.")).toBeVisible()
})

/** In a conversation: the state of today, and what it was when it was written. */
export const InAnswer = meta.story({
  decorators: [(Story) => <div className="w-full max-w-2xl">{Story()}</div>],
  render: () => (
    <TemplateInAnswer
      then="Two tests were failing"
      time={<RelativeTime at={Date.now() - 3 * 3_600_000} />}
    >
      <SampleFrame id="checks" />
    </TemplateInAnswer>
  ),
})
InAnswer.test("says what it showed then", async ({ canvas }) => {
  await expect(canvas.getByRole("figure")).toHaveTextContent("Two tests were failing")
})
