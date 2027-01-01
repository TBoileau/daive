import { expect, fn } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { Generic } from "../../src/content/index.ts"
import { sampleOf } from "./samples.tsx"

const meta = preview.meta({
  title: "Templates/Generic",
  component: Generic,
  tags: ["new"],
  args: { label: "What it shows", content: sampleOf("issues").content },
  parameters: { controls: { include: [] } },
  decorators: [(Story) => <div className="max-w-3xl">{Story()}</div>],
})

export const ListOfItems = meta.story({})
ListOfItems.test("says the state in words", async ({ canvas }) => {
  await expect(canvas.getByText("Blocked")).toBeVisible()
  await expect(canvas.getByRole("link", { name: /cart/ })).toHaveAttribute("href", "#a")
})

export const Rows = meta.story({
  args: {
    content: {
      type: "table",
      columns: ["Package", "Tests", "Time"],
      rows: [
        ["core", 1201, "7 s"],
        ["ui", 432, "2 s"],
        ["sdk", null, "1 s"],
      ],
    },
  },
})

export const Figure = meta.story({ args: { content: sampleOf("quota").content } })
Figure.test("says which way it goes", async ({ canvas }) => {
  await expect(canvas.getByText("+44 since the first value")).toBeVisible()
  await expect(canvas.getByRole("img", { name: "What it shows, from 18 to 62" })).toBeVisible()
})

export const Lines = meta.story({
  args: {
    content: {
      type: "chart",
      kind: "line",
      categories: ["Mon", "Tue", "Wed", "Thu", "Fri"],
      series: [
        { name: "Opened", values: [3, 5, 2, 8, 4] },
        { name: "Merged", values: [1, 4, 4, 6] },
      ],
    },
  },
})
export const Bars = meta.story({ args: { content: sampleOf("merged").content } })

export const InSteps = meta.story({ args: { content: sampleOf("checks").content } })
InSteps.test("says where each step is", async ({ canvas }) => {
  for (const state of ["Done", "Failed", "In progress", "Not started"]) {
    await expect(canvas.getByText(state)).toBeVisible()
  }
})

export const Words = meta.story({ args: { content: sampleOf("note").content } })

export const Links = meta.story({
  args: {
    content: {
      type: "links",
      links: [
        { title: "The issue", href: "/issues/SHOP-101", detail: "Where it is explained" },
        { title: "The preview", href: "https://example.com/preview" },
        { title: "One that leads nowhere safe", href: "javascript:alert(1)" },
      ],
    },
  },
})
Links.test("follows only what is safe", async ({ canvas }) => {
  await expect(canvas.getAllByRole("link")).toHaveLength(2)
  await expect(canvas.getByRole("link", { name: /preview/ })).toHaveAttribute("target", "_blank")
})

/** An image of another site is a link: drawn, it would tell that site I read it. */
export const ImageOfAnotherSite = meta.story({
  args: {
    content: { type: "image", src: "https://example.com/shot.png", alt: "The page before" },
  },
})
ImageOfAnotherSite.test("is not loaded", async ({ canvas }) => {
  await expect(canvas.queryByRole("img")).toBeNull()
  await expect(canvas.getByRole("link", { name: /^The page before/ })).toBeVisible()
})

export const Image = meta.story({
  args: {
    content: {
      type: "image",
      src: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
      alt: "The page after",
    },
  },
})

export const Deadline = meta.story({
  args: { content: { type: "deadline", at: Date.now() + 3 * 86_400_000, label: "Release 2.4" } },
})
Deadline.test("says how far it is, and the day", async ({ canvas }) => {
  await expect(canvas.getByText("in 3 days")).toBeVisible()
})
export const DeadlinePast = meta.story({
  args: { content: { type: "deadline", at: Date.now() - 2 * 86_400_000 } },
})

export const Comparison = meta.story({
  args: {
    onChoose: fn(),
    content: {
      type: "comparison",
      choices: [
        {
          ...{ name: "A column", summary: "The discount is kept with the cart.", advised: true },
          pros: ["Survives a refresh", "One migration"],
          cons: ["Two places say the price"],
        },
        {
          ...{ name: "The session", summary: "The discount is kept in the cookie." },
          pros: ["No migration"],
          cons: ["Lost on another device", "4 kB at most"],
        },
      ],
    },
  },
})
Comparison.test("is answered with a button", async ({ canvas, args, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Pick The session" }))
  await expect(args.onChoose).toHaveBeenCalledWith(1)
})
