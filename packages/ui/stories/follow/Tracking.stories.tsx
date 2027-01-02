import { Circle, CircleCheck, Clock, LoaderCircle } from "lucide-react"
import { useState } from "react"
import { expect, fn, screen, within } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { Toaster, type TrackedItem, Tracking, type TrackingProps } from "../../src/index.ts"

const ITEMS: ReadonlyArray<TrackedItem> = [
  { key: "1", title: "Keep the discount", state: "done", href: "#1", note: "Merged" },
  { key: "2", title: "Show the delivery date", state: "doing", href: "#2", note: "shop#42" },
  { key: "3", title: "Pay with a gift card", state: "todo", note: "After the delivery date" },
  { key: "4", title: "Cut the weight of pictures", state: "todo" },
]

const Live = (args: TrackingProps) => {
  const [items, setItems] = useState(args.items)
  const [look, setLook] = useState(args.look)
  return (
    <Tracking
      {...args}
      items={items}
      look={look}
      onLook={args.onLook && setLook}
      onMove={
        args.onMove &&
        (async (places) => {
          const why = (await args.onMove?.(places)) ?? null
          if (why !== null) return why
          setItems(
            places.flatMap(({ key, state }) => {
              const item = items.find((one) => one.key === key)
              return item === undefined ? [] : [{ ...item, state }]
            }),
          )
          return null
        })
      }
      onRemove={
        args.onRemove &&
        ((key) => {
          args.onRemove?.(key)
          setItems(items.filter((one) => one.key !== key))
        })
      }
    />
  )
}

const meta = preview.meta({
  title: "Follow/Tracking",
  component: Tracking,
  tags: ["new"],
  args: {
    "aria-label": "Milestone 3",
    items: ITEMS,
    look: "list",
    states: [
      { id: "todo", label: "To do", icon: Circle, tone: "neutral" },
      { id: "doing", label: "At work", icon: LoaderCircle, tone: "working" },
      { id: "review", label: "To review", icon: Clock, tone: "waiting" },
      { id: "done", label: "Done", icon: CircleCheck, tone: "success" },
    ],
    onLook: fn(),
    onMove: fn(async () => null),
    onRemove: fn(),
  },
  render: (args: TrackingProps) => <Live {...args} />,
})

export const AsList = meta.story({})
AsList.test("takes another form", async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("radio", { name: "Board" }))
  await expect(canvas.getByRole("region", { name: "To review" })).toBeVisible()
})
AsList.test("removes one", async ({ canvas, args, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Remove Pay with a gift card" }))
  await expect(args.onRemove).toHaveBeenCalledWith("3")
  // Its button went with it: the next one has the focus.
  await expect(
    canvas.getByRole("button", { name: "Remove Cut the weight of pictures" }),
  ).toHaveFocus()
})
/** Its service takes its time: each move starts from the one before. */
export const Slow = meta.story({ args: { onMove: fn(() => new Promise<null>(() => {})) } })
Slow.test("loses no move", async ({ canvas, args, userEvent }) => {
  canvas.getByRole("button", { name: /^Move Keep the discount/ }).focus()
  await userEvent.keyboard(" {ArrowDown} ")
  canvas.getByRole("button", { name: /^Move Cut the weight/ }).focus()
  await userEvent.keyboard(" {ArrowUp} ")
  await expect(args.onMove).toHaveBeenLastCalledWith([
    { key: "2", state: "doing" },
    { key: "1", state: "done" },
    { key: "4", state: "todo" },
    { key: "3", state: "todo" },
  ])
})

export const AsBoard = meta.story({ args: { look: "board" } })
AsBoard.test("moves one to another state", async ({ canvas, args, userEvent }) => {
  canvas.getByRole("button", { name: "Move Show the delivery date" }).focus()
  await userEvent.keyboard(" {ArrowRight} ")
  await expect(args.onMove).toHaveBeenLastCalledWith([
    { key: "1", state: "done" },
    { key: "2", state: "review" },
    { key: "3", state: "todo" },
    { key: "4", state: "todo" },
  ])
})

/** A state its service added since: what has it is not lost. */
export const UnknownState = meta.story({
  args: { look: "board", items: [...ITEMS, { key: "5", title: "Ship it", state: "blocked" }] },
})
UnknownState.test("has a column of its own", async ({ canvas }) => {
  const other = within(canvas.getByRole("region", { name: "Other" }))
  await expect(other.getByText("Ship it")).toBeVisible()
})

export const AsSteps = meta.story({ args: { look: "steps" } })
AsSteps.test("moves one, and keeps the focus on it", async ({ canvas, args, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Move Pay with a gift card down" }))
  await expect(args.onMove).toHaveBeenLastCalledWith(
    ["1", "2", "4", "3"].map((key) => ({
      key,
      state: ITEMS.find((one) => one.key === key)?.state,
    })),
  )
  await expect(canvas.getByRole("button", { name: "Move Pay with a gift card up" })).toHaveFocus()
})

/** Nothing to do with it but read it. */
export const ReadOnly = meta.story({
  args: { look: "steps", onLook: undefined, onMove: undefined, onRemove: undefined },
})
/** Nothing to hold in it. */
export const ReadOnlyBoard = meta.story({
  args: { look: "board", onLook: undefined, onMove: undefined, onRemove: undefined },
})
ReadOnlyBoard.test("offers no move", async ({ canvas }) => {
  await expect(canvas.queryByRole("button")).toBeNull()
})
/** Why it was refused is said, and it stays where it was. */
export const Refused = meta.story({
  decorators: [
    (Story) => (
      <>
        <Story />
        <Toaster />
      </>
    ),
  ],
  args: {
    look: "steps",
    onMove: fn(async () => ({ literal: "It waits for the delivery date." })),
  },
})
Refused.test("says why", async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Move Pay with a gift card up" }))
  await expect(await screen.findByText("It waits for the delivery date.")).toBeInTheDocument()
})
export const Narrow = meta.story({
  args: { look: "steps" },
  decorators: [
    (Story) => (
      <div className="w-80">
        <Story />
      </div>
    ),
  ],
})
