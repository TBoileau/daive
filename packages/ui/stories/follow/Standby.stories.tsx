import { useState } from "react"
import { expect, fn, within } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { Input, RunningNow, Standby, StandbySwitch } from "../../src/index.ts"
import { noControl } from "../support/args.ts"

const meta = preview.meta({
  title: "Follow/Standby",
  component: Standby,
  tags: ["new"],
  args: {
    on: true,
    onChange: fn(),
    since: "since 14:20",
    queued: 4,
    children: (
      <RunningNow
        title="At work"
        empty="Nothing runs."
        items={[
          { key: "a", title: "Keep the discount", href: "#a", state: "asleep" },
          { key: "b", title: "Review shop#42", href: "#b", state: "asksPermission" },
        ]}
      />
    ),
  },
  argTypes: { children: noControl },
})

export const Default = meta.story({})
Default.test("says what waits, and resumes", async ({ canvas, args, userEvent }) => {
  await expect(canvas.getByText(/4 things happened meanwhile/)).toBeVisible()
  await userEvent.click(canvas.getByRole("button", { name: "Resume" }))
  await expect(args.onChange).toHaveBeenCalledWith(false)
})
export const WithReason = meta.story({
  args: { reason: "The spending limit is reached: 20% of the 5-hour limit.", queued: 0 },
})
export const Resuming = meta.story({ args: { pending: true } })

const Switched = () => {
  const [on, setOn] = useState(false)
  return (
    <div className="flex flex-col items-start gap-4">
      <StandbySwitch on={on} onChange={setOn} />
      <Standby on={on} onChange={setOn} className="w-full">
        <Input aria-label="A note" />
      </Standby>
    </div>
  )
}
/** The switch, as a page's header has it. */
export const Switch = meta.story({ render: () => <Switched /> })
Switch.test("loses nothing of what was typed", async ({ canvas, userEvent }) => {
  await userEvent.type(canvas.getByRole("textbox"), "Ask Grace")
  await userEvent.click(canvas.getByRole("button", { name: "Put in standby" }))
  await expect(canvas.getByRole("status")).toHaveTextContent("In standby")
  await expect(canvas.getByRole("textbox")).toHaveValue("Ask Grace")
  await userEvent.click(within(canvas.getByRole("status")).getByRole("button", { name: "Resume" }))
  // Its button went with the banner: what is read next has the focus, not the whole page.
  await expect(document.body).not.toHaveFocus()
})
