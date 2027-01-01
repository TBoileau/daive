import { useState } from "react"
import { expect, fireEvent, fn, waitFor } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { type GridPlace, TemplateGrid } from "../../src/index.ts"
import { SampleFrame, sampleOf } from "./samples.tsx"

const PLACES: ReadonlyArray<GridPlace> = [
  { id: "issues", x: 0, y: 0, w: 7, h: 4 },
  { id: "quota", x: 7, y: 0, w: 5, h: 2 },
  { id: "note", x: 7, y: 2, w: 5, h: 2 },
  { id: "checks", x: 0, y: 4, w: 5, h: 4 },
  { id: "merged", x: 5, y: 4, w: 7, h: 4 },
]
const changed = fn()

const meta = preview.meta({
  title: "Templates/TemplateGrid",
  component: TemplateGrid,
  tags: ["new"],
  args: {
    "aria-label": "Home",
    places: PLACES,
    nameOf: (id: string) => sampleOf(id).name,
    leastOf: () => ({ w: 3, h: 2 }),
    renderItem: (id: string) => <SampleFrame id={id} />,
    onChange: changed,
    editing: true,
  },
  parameters: { controls: { include: ["editing"] } },
  render: function Render({ places: first, onChange, onRemove: _, ...args }) {
    const [places, setPlaces] = useState(first)
    return (
      <TemplateGrid
        {...args}
        places={places}
        onChange={(next) => {
          onChange?.(next)
          setPlaces(next)
        }}
        onRemove={(id) => setPlaces(places.filter((place) => place.id !== id))}
      />
    )
  },
})

const lastPlace = (id: string) =>
  (changed.mock.lastCall?.[0] as ReadonlyArray<GridPlace> | undefined)?.find(
    (place) => place.id === id,
  )

/** As a page shows it: nothing moves. */
export const Default = meta.story({ args: { editing: false } })
Default.test("shows no handle", async ({ canvas }) => {
  await expect(canvas.queryByRole("button", { name: /^Move / })).toBeNull()
  await expect(canvas.getAllByRole("listitem").length).toBeGreaterThan(4)
})

/** Each has a grip, a way out and a corner; what it holds is not used meanwhile. */
export const Editing = meta.story({})
Editing.test(
  "moves and resizes with the arrows, and keeps the focus",
  async ({ canvas, userEvent }) => {
    const grip = canvas.getByRole("button", { name: "Move Quota" })
    grip.focus()
    await userEvent.keyboard("{ArrowDown}")
    await expect(lastPlace("quota")).toMatchObject({ x: 7, y: 2 })
    await expect(lastPlace("note")).toMatchObject({ x: 7, y: 0 })
    await expect(canvas.getByRole("button", { name: "Move Quota" })).toHaveFocus()
    await expect(canvas.getByRole("status")).toHaveTextContent("Quota is at column 8, row 3.")

    canvas.getByRole("button", { name: "Resize Quota" }).focus()
    await userEvent.keyboard("{ArrowLeft}{ArrowDown}")
    await expect(lastPlace("quota")).toMatchObject({ w: 4, h: 3 })
    await userEvent.keyboard("{ArrowLeft}{ArrowLeft}{ArrowLeft}")
    await expect(lastPlace("quota")).toMatchObject({ w: 3 })
  },
)
Editing.test("moves with the pointer, and the others make room", async ({ canvas }) => {
  const grip = canvas.getByRole("button", { name: "Move Quota" })
  grip.setPointerCapture = () => {}
  const at = { pointerId: 1, button: 0, clientX: 900, clientY: 100 }
  await fireEvent.pointerDown(grip, at)
  await fireEvent.pointerMove(grip, { ...at, clientX: 100 })
  await fireEvent.pointerUp(grip, { ...at, clientX: 100 })
  await expect(lastPlace("quota")).toMatchObject({ x: 0, y: 0 })
  await expect(lastPlace("issues")).toMatchObject({ x: 0, y: 2 })
})
Editing.test("leaves all as it was when Escape is pressed while it moves", async ({ canvas }) => {
  changed.mockClear()
  const grip = canvas.getByRole("button", { name: "Move Quota" })
  grip.setPointerCapture = () => {}
  const at = { pointerId: 1, button: 0, clientX: 900, clientY: 100 }
  await fireEvent.pointerDown(grip, at)
  await fireEvent.pointerMove(grip, { ...at, clientX: 100 })
  await fireEvent.keyDown(grip, { key: "Escape" })
  await fireEvent.pointerUp(grip, { ...at, clientX: 100 })
  await expect(changed).not.toHaveBeenCalled()
})
Editing.test("is removed", async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Remove Quick note" }))
  await expect(canvas.queryByRole("button", { name: "Move Quick note" })).toBeNull()
  await expect(canvas.getByRole("button", { name: "Move Live checks" })).toHaveFocus()
  await expect(canvas.getByRole("status")).toHaveTextContent("Quick note is removed.")
})
Editing.test(
  "does not take the focus back after an arrow that did nothing",
  async ({ canvas, userEvent }) => {
    canvas.getByRole("button", { name: "Move Quota" }).focus()
    await userEvent.keyboard("{ArrowUp}")
    const other = canvas.getByRole("button", { name: "Move Live checks" })
    await userEvent.click(canvas.getByRole("button", { name: "Remove Quick note" }))
    await expect(other).toHaveFocus()
  },
)

/** In a narrow place: one column, in the order one reads them. */
export const Narrow = meta.story({
  decorators: [
    (Story) => (
      <div className="w-80">
        <Story />
      </div>
    ),
  ],
})
Narrow.test("changes places with the next one, by a button", async ({ canvas, userEvent }) => {
  await waitFor(() => expect(canvas.queryByRole("button", { name: "Resize Quota" })).toBeNull())
  await userEvent.click(canvas.getByRole("button", { name: "Move Quota up" }))
  const all = canvas.getAllByRole("button", { name: /^Move .* up$/ })
  await expect(all[0]).toBe(canvas.getByRole("button", { name: "Move Quota up" }))
  await expect(canvas.getByRole("button", { name: "Move Quota up" })).toHaveFocus()
})
