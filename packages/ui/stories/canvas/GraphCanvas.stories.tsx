import { ShieldAlert } from "lucide-react"
import { expect, fn } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { GraphCanvas, GraphLegend, type GraphNode } from "../../src/index.ts"

const hub = { shape: "hexagon", tint: "violet" } as const
const decision = { shape: "diamond", tint: "amber" } as const
const fact = { shape: "circle", tint: "sky" } as const
const howTo = { shape: "square", tint: "emerald" } as const

const NODES: ReadonlyArray<GraphNode> = [
  { id: "api", label: "API", ...hub },
  { id: "web", label: "Web", ...hub },
  { id: "rate", label: "Rate limit per key", ...decision },
  { id: "cursor", label: "Cursor pagination", ...decision },
  { id: "cache", label: "Cache the catalog", ...decision },
  { id: "redirect", label: "Login redirect", ...fact },
  { id: "webhooks", label: "Webhook retries", ...fact },
  {
    id: "health",
    label: "Health endpoint",
    ...fact,
    mark: { icon: ShieldAlert, label: "Written after a text from outside", tone: "warning" },
  },
  { id: "deploy", label: "Deploy the API", ...howTo },
  { id: "review", label: "Review a change", ...howTo },
  { id: "dark", label: "Dark mode", ...decision },
  {
    id: "rollback",
    label: "Roll back",
    shape: "square",
    dashed: true,
    description: "Not written yet",
  },
]

const meta = preview.meta({
  title: "Canvas/GraphCanvas",
  component: GraphCanvas,
  parameters: { controls: { include: ["focus", "depth", "compact"] } },
  args: {
    nodes: NODES,
    edges: [
      ["api", "rate"],
      ["api", "cursor"],
      ["api", "cache"],
      ["api", "redirect"],
      ["api", "webhooks"],
      ["api", "health"],
      ["api", "deploy"],
      ["deploy", "health"],
      ["deploy", "rollback"],
      ["review", "deploy"],
      ["web", "dark"],
      ["web", "redirect"],
      ["cursor", "cache"],
    ].map(([source = "", target = ""]) => ({ source, target })),
    label: "Notes and their links",
    onOpen: fn(),
    legend: [
      { shape: "hexagon", label: "Hub" },
      { shape: "diamond", label: "Decision" },
      { shape: "circle", label: "Knowledge" },
      { shape: "square", label: "How-to" },
      { shape: "square", dashed: true, label: "Not written yet" },
    ],
  },
  decorators: [
    (Story) => (
      <div className="h-[460px]">
        <Story />
      </div>
    ),
  ],
})

export const Whole = meta.story({})

Whole.test("opens a note from the keyboard", async ({ canvas, args, userEvent }) => {
  const node = await canvas.findByRole("button", { name: /^API/ })
  node.focus()
  await userEvent.keyboard("{Enter}")
  await expect(args.onOpen).toHaveBeenCalledWith("api")
})

/** What is around one of them. */
export const Around = meta.story({ args: { focus: "deploy", depth: 1, compact: true } })
/** Its key, placed elsewhere. */
export const Legend = meta.story({
  render: (args) => <GraphLegend items={args.legend ?? []} />,
})
/** More than can be read: it says so, and draws none. */
export const TooMany = meta.story({ args: { max: 5 } })
