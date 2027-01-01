import { expect, screen, waitFor } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import {
  Avatar,
  Button,
  Dialog,
  Field,
  HoverCard,
  Input,
  Popover,
  PopoverClose,
  StaysInteractive,
} from "../../src/index.ts"

const meta = preview.meta({
  title: "Overlays/Popover",
  component: Popover,
  subcomponents: { HoverCard, PopoverClose, StaysInteractive },
  args: {
    trigger: <Button>Share</Button>,
    className: "w-72 p-4",
    "aria-label": "Share",
    children: (
      <div className="flex flex-col gap-3">
        <Field label="Invite">
          {(ids) => (
            <Input id={ids.id} aria-describedby={ids.describedBy} placeholder="ana@example.com" />
          )}
        </Field>
        <PopoverClose asChild>
          <Button variant="primary">Send</Button>
        </PopoverClose>
      </div>
    ),
  },
})

export const Default = meta.story({})

Default.test("opens, then closes from inside", async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Share" }))
  await waitFor(() => expect(screen.getByRole("dialog", { name: "Share" })).toBeVisible())
  await userEvent.click(screen.getByRole("button", { name: "Send" }))
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
})

export const Opened = meta.story({
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Share" }))
    await waitFor(() => expect(screen.getByRole("dialog")).toBeVisible())
  },
})

/** A panel that stays in use while a dialog is open. */
export const BesideADialog = meta.story({
  render: () => (
    <>
      <StaysInteractive
        as="aside"
        aria-label="Assistant"
        className="fixed right-4 bottom-4 z-[55] w-64 rounded-xl border border-default bg-overlay p-4 shadow-lg"
      >
        <Input aria-label="Ask" placeholder="Still usable" />
      </StaysInteractive>
      <Dialog open onOpenChange={() => {}} title="A dialog">
        The page is out of reach, the panel is not.
      </Dialog>
    </>
  ),
  play: async ({ userEvent }) => {
    const field = await screen.findByRole("textbox", { name: "Ask" })
    await userEvent.type(field, "hello")
    await expect(field).toHaveValue("hello")
    await expect(screen.getByRole("dialog")).toBeInTheDocument()
  },
})

/** A glance at something without leaving the line: on hover, and on focus. */
export const OnHover = meta.story({
  tags: ["new"],
  render: () => (
    <p className="text-body">
      Reviewed by{" "}
      <HoverCard
        trigger={
          <a href="#ana" className="text-link underline">
            Ana Lopez
          </a>
        }
      >
        <div className="flex items-center gap-3">
          <Avatar name="Ana Lopez" size="xl" />
          <div className="flex flex-col">
            <span className="text-body font-medium">Ana Lopez</span>
            <span className="text-small text-secondary">14 reviews this month</span>
          </div>
        </div>
      </HoverCard>
    </p>
  ),
})

OnHover.test("shows on hover", async ({ canvas, userEvent }) => {
  await userEvent.hover(canvas.getByRole("link", { name: "Ana Lopez" }))
  await waitFor(() => expect(screen.getByText("14 reviews this month")).toBeVisible(), {
    timeout: 3000,
  })
})
