import { Bot, CircleCheck, FileCode, GitBranch, ListChecks, Play, Repeat } from "lucide-react"
import { useState } from "react"
import { expect, fn } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import {
  FlowCanvas,
  type FlowEdge,
  type FlowNode,
  type FlowPickItem,
  type XY,
} from "../../src/index.ts"

const NODES: ReadonlyArray<FlowNode> = [
  {
    id: "start",
    icon: Play,
    tint: "violet",
    label: "Start",
    exits: [{ id: "next" }],
    hasInput: false,
    shape: "start",
  },
  {
    id: "ask",
    icon: ListChecks,
    tint: "amber",
    label: "Ask for the scope",
    summary: "scope",
    exits: [{ id: "next" }],
    hasInput: true,
  },
  {
    id: "check",
    icon: GitBranch,
    tint: "indigo",
    label: "Are there tests?",
    exits: [
      { id: "yes", label: "Yes" },
      { id: "no", label: "No" },
    ],
    hasInput: true,
    issues: 1,
  },
  {
    id: "tests",
    icon: FileCode,
    tint: "sky",
    label: "Run the tests",
    summary: "tests.sh",
    exits: [{ id: "next" }],
    hasInput: true,
  },
  {
    id: "review",
    icon: Bot,
    tint: "violet",
    label: "Write them",
    exits: [{ id: "next" }],
    hasInput: true,
  },
  {
    id: "done",
    icon: CircleCheck,
    tint: "emerald",
    label: "Done",
    exits: [],
    hasInput: true,
    shape: "end",
  },
]
const EDGES: ReadonlyArray<FlowEdge> = [
  { id: "e1", source: "start", exit: "next", target: "ask" },
  { id: "e2", source: "ask", exit: "next", target: "check" },
  { id: "e3", source: "check", exit: "yes", target: "tests" },
  { id: "e4", source: "check", exit: "no", target: "review" },
  { id: "e5", source: "tests", exit: "next", target: "done" },
  { id: "e6", source: "review", exit: "next", target: "ask" },
]
const PALETTE: ReadonlyArray<FlowPickItem> = [
  {
    type: "script",
    icon: FileCode,
    tint: "sky",
    label: "Script",
    description: "Runs a command.",
    group: "Actions",
  },
  {
    type: "agent",
    icon: Bot,
    tint: "violet",
    label: "Agent",
    description: "Asks an agent.",
    group: "Actions",
  },
  {
    type: "loop",
    icon: Repeat,
    tint: "indigo",
    label: "Loop",
    description: "Does it for each item.",
    group: "Logic",
  },
]

const meta = preview.meta({
  title: "Canvas/FlowCanvas",
  component: FlowCanvas,
  parameters: { controls: { include: ["mode", "overview"] } },
  args: { nodes: NODES, edges: EDGES, mode: "edit", selected: [], onSelect: fn(), onAdd: fn() },
  decorators: [
    (Story) => (
      <div className="h-[520px] overflow-hidden rounded-xl border border-default">
        <Story />
      </div>
    ),
  ],
  render: function Render(args) {
    const [positions, setPositions] = useState<Readonly<Record<string, XY>>>({})
    const [edges, setEdges] = useState(args.edges)
    const [selected, setSelected] = useState(args.selected)
    const moved = args.nodes.map((node) => ({ ...node, position: positions[node.id] }))
    const nodes = moved.every((node) => node.position !== undefined) ? moved : args.nodes
    return (
      <FlowCanvas
        {...args}
        nodes={nodes}
        edges={edges}
        selected={selected}
        onSelect={(ids) => {
          setSelected(ids)
          args.onSelect(ids)
        }}
        palette={PALETTE}
        onMove={(moves) => setPositions((all) => ({ ...all, ...moves }))}
        onTidyUp={setPositions}
        onConnect={(source, exit, target) =>
          setEdges((all) => [
            ...all.filter((edge) => !(edge.source === source && edge.exit === exit)),
            { id: `${source}-${exit}-${target}`, source, exit, target },
          ])
        }
        onDelete={(removed) =>
          setEdges((all) => all.filter((edge) => !removed.edges.some((one) => one.id === edge.id)))
        }
      />
    )
  },
})

/** Steps and what leads from one to the next: dragged, linked, added from the palette. */
export const Editable = meta.story({})

Editable.test("adds a step from the palette", async ({ canvas, args, userEvent }) => {
  await expect(await canvas.findByText("Ask for the scope")).toBeVisible()
  await userEvent.click(await canvas.findByRole("button", { name: "Add a node" }))
  await userEvent.click(await canvas.findByRole("button", { name: /Script/ }))
  await expect(args.onAdd).toHaveBeenCalledWith("script", expect.anything())
})

/** The same, while it runs: each step's state, and the way it took. */
export const Running = meta.story({
  render: (args) => (
    <FlowCanvas
      {...args}
      mode="view"
      nodes={NODES.map((node) => ({
        ...node,
        issues: undefined,
        status: ["start", "ask", "check"].includes(node.id)
          ? "done"
          : node.id === "tests"
            ? "running"
            : "pending",
      }))}
      edges={EDGES.map((edge) => ({ ...edge, taken: ["e1", "e2", "e3"].includes(edge.id) }))}
    />
  ),
})
