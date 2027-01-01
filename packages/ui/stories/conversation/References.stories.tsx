import { Bot, CircleDot, MessagesSquare } from "lucide-react"
import { useState } from "react"
import { expect, fn, waitFor } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import {
  Conversation,
  Message,
  ReferenceChip,
  SidePane,
  SplitPane,
  StateMark,
} from "../../src/index.ts"
import { iconArg } from "../support/args.ts"

const meta = preview.meta({
  title: "Conversation/ReferenceChip",
  component: ReferenceChip,
  tags: ["new"],
  args: { icon: Bot, kind: "Agent", name: "Code review", onOpen: fn() },
  argTypes: { icon: iconArg },
})

export const Default = meta.story({})

Default.test("opens what it points at", async ({ canvas, args, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Agent Code review" }))
  await expect(args.onOpen).toHaveBeenCalledOnce()
})

export const Running = meta.story({
  args: { icon: MessagesSquare, kind: "Session", name: "Fix the redirect", state: "working" },
})
/** Deleted, or of a plugin that is off: still read, no longer opened. */
export const Unavailable = meta.story({ args: { unavailable: true } })

Unavailable.test("is no button", async ({ canvas }) => {
  await expect(canvas.queryByRole("button")).toBeNull()
  await expect(canvas.getByText("No longer available")).toBeInTheDocument()
})

/** In an answer, with what it points at beside the conversation. */
export const BesideConversation = meta.story({
  parameters: { layout: "fullscreen" },
  render: function Render() {
    const [open, setOpen] = useState(false)
    return (
      <div className="h-[560px]">
        <SplitPane
          id="story-references"
          cover={720}
          panes={[
            {
              id: "conversation",
              default: "fill",
              min: 280,
              children: (
                <Conversation aria-label="Fix the redirect">
                  <Message from="assistant" author="Claude">
                    <p>
                      I started{" "}
                      <ReferenceChip
                        icon={Bot}
                        kind="Agent"
                        name="Code review"
                        state="working"
                        open={open}
                        onOpen={() => setOpen(!open)}
                      />{" "}
                      on <ReferenceChip icon={CircleDot} kind="Issue" name="DAIVE-25" />.
                    </p>
                  </Message>
                </Conversation>
              ),
            },
            ...(open
              ? [
                  {
                    id: "reference",
                    label: "Code review",
                    default: 360,
                    min: 280,
                    children: (
                      <SidePane
                        title="Code review"
                        icon={<Bot aria-hidden className="size-4 text-secondary" />}
                        description="Agent"
                        href="#review"
                        onClose={() => setOpen(false)}
                      >
                        <div className="p-4">
                          <StateMark state="working" />
                        </div>
                      </SidePane>
                    ),
                  },
                ]
              : []),
          ]}
        />
      </div>
    )
  },
})

BesideConversation.test("opens a pane, and closes it", async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: /Code review/ }))
  await userEvent.click(await canvas.findByRole("button", { name: "Close Code review" }))
  await waitFor(() => expect(canvas.queryByRole("heading", { name: "Code review" })).toBeNull())
})
