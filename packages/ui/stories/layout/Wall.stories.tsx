import { useState } from "react"
import { expect, waitFor } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { Conversation, Message, Wall, WallTile, type WorkState } from "../../src/index.ts"

interface Tile {
  readonly key: string
  readonly title: string
  readonly state: WorkState
  readonly place: string
}

const TILES: ReadonlyArray<Tile> = [
  { key: "a", title: "Fix the redirect", state: "working", place: "api, fix/redirect" },
  { key: "b", title: "Paginate the pipelines", state: "asksPermission", place: "api" },
  { key: "c", title: "Release notes", state: "idle", place: "web" },
  { key: "d", title: "Review 42", state: "failed", place: "web, feat/login" },
]

const meta = preview.meta({
  title: "Layout/Wall",
  component: Wall,
  tags: ["new"],
  args: {
    "aria-label": "Sessions",
    tiles: TILES,
    getKey: () => "",
    nameOf: () => "",
    renderTile: () => null,
    onReorder: () => {},
  },
  parameters: { layout: "fullscreen", controls: { include: ["columns"] } },
  render: function Render({ columns, tiles }) {
    const [order, setOrder] = useState(tiles as ReadonlyArray<Tile>)
    const [expanded, setExpanded] = useState<string | null>(null)
    return (
      <div className="h-[720px] bg-canvas p-3">
        <Wall
          aria-label="Sessions"
          columns={columns}
          tiles={order}
          getKey={(tile) => tile.key}
          nameOf={(tile) => tile.title}
          expanded={expanded}
          onReorder={(keys) =>
            setOrder(keys.flatMap((key) => order.filter((tile) => tile.key === key)))
          }
          renderTile={(tile, { grip }) => (
            <WallTile
              title={tile.title}
              href={`#${tile.key}`}
              state={tile.state}
              place={tile.place}
              meta="4 min"
              grip={grip}
              expanded={expanded === tile.key}
              onExpandedChange={(next) => setExpanded(next ? tile.key : null)}
            >
              <Conversation aria-label={tile.title}>
                <Message from="user" author="Ana">
                  Can you take care of it?
                </Message>
                <Message from="assistant" author="Claude">
                  I read the code first.
                </Message>
              </Conversation>
            </WallTile>
          )}
        />
      </div>
    )
  },
})

const titles = (canvas: { getAllByRole: (role: string, options: object) => Array<HTMLElement> }) =>
  canvas.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent)

/** Each conversation stays live; the edge says which works and which waits for me. */
export const Default = meta.story({})

Default.test("moves a tile with the arrows", async ({ canvas, userEvent }) => {
  const grip = canvas.getByRole("button", { name: "Move Fix the redirect" })
  grip.focus()
  await userEvent.keyboard("{ArrowRight}")
  await waitFor(() =>
    expect(titles(canvas).slice(0, 2)).toEqual(["Paginate the pipelines", "Fix the redirect"]),
  )
  await expect(canvas.getByRole("button", { name: "Move Fix the redirect" })).toHaveFocus()
  await expect(canvas.getByText("Fix the redirect, position 2 of 4.")).toBeInTheDocument()
})

Default.test("gives one the whole wall, and back", async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Expand Release notes" }))
  await expect(canvas.getByRole("link", { name: "Review 42" }).closest("[inert]")).not.toBeNull()
  await userEvent.click(canvas.getByRole("button", { name: "Shrink Release notes" }))
  await expect(canvas.getByRole("link", { name: "Review 42" })).toBeVisible()
})

export const OneTile = meta.story({ args: { tiles: TILES.slice(0, 1) } })
export const Phone = meta.story({ globals: { viewport: { value: "phone", isRotated: false } } })

Default.test(
  "does not take the focus later for a move that did nothing",
  async ({ canvas, userEvent }) => {
    canvas.getByRole("button", { name: "Move Fix the redirect" }).focus()
    await userEvent.keyboard("{ArrowLeft}")
    await userEvent.click(canvas.getByRole("button", { name: "Expand Release notes" }))
    await userEvent.click(canvas.getByRole("button", { name: "Shrink Release notes" }))
    await expect(canvas.getByRole("button", { name: "Move Fix the redirect" })).not.toHaveFocus()
  },
)
