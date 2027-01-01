import { GitBranch } from "lucide-react"
import { useState } from "react"
import { expect, screen, waitFor } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { Combobox, type ComboboxOption } from "../../src/index.ts"
import { BRANCHES, PROJECTS } from "../support/samples.ts"

const branches: ReadonlyArray<ComboboxOption<string>> = BRANCHES.map((name) => ({
  value: name,
  label: name,
  icon: GitBranch,
  ...(name === "main" ? { meta: "protected", disabledReason: "Nobody pushes to it." } : {}),
}))

const meta = preview.meta({
  title: "Inputs/Combobox",
  component: Combobox,
  decorators: [
    (Story) => (
      <div className="max-w-sm">
        <Story />
      </div>
    ),
  ],
  // Each story below holds its own value: the controls document the props.
  args: { options: branches, value: null, onChange: () => {} },
  parameters: { controls: { disable: true } },
})

/** One choice among many, searched. */
export const Single = meta.story({
  render: function Single() {
    const [branch, setBranch] = useState<string | null>("feat/login-redirect")
    return (
      <Combobox
        aria-label="Branch"
        options={branches}
        value={branch}
        onChange={setBranch}
        placeholder="Choose a branch"
        mono
      />
    )
  },
})

Single.test("searches, and picks with Enter", async ({ canvas, userEvent }) => {
  const field = canvas.getByRole("combobox", { name: "Branch" })
  await userEvent.click(field)
  await userEvent.clear(field)
  await userEvent.type(field, "pagination")
  await screen.findByRole("option", { name: /pipeline-pagination/ })
  await userEvent.keyboard("{Enter}")
  await expect(field).toHaveValue("feat/pipeline-pagination")
})

/** Several, as chips; a word it does not know can be added. */
export const Multiple = meta.story({
  render: function Multiple() {
    const [labels, setLabels] = useState<ReadonlyArray<string>>(["frontend", "security"])
    return (
      <Combobox
        multiple
        aria-label="Labels"
        options={["frontend", "backend", "security", "bug", "docs"].map((name) => ({
          value: name,
          label: name,
        }))}
        value={labels}
        onChange={setLabels}
        placeholder="Add a label"
        creatable={(typed) => typed.toLowerCase()}
      />
    )
  },
})

/** Its options come from a server as one types. */
export const Searched = meta.story({
  render: function Searched() {
    const [project, setProject] = useState<string | null>(null)
    return (
      <Combobox
        aria-label="Project"
        options={async (query, signal) => {
          await new Promise((resolve) => setTimeout(resolve, 150))
          if (signal.aborted) throw new Error("aborted")
          return PROJECTS.filter((name) => name.includes(query.trim())).map((name) => ({
            value: name,
            label: name,
          }))
        }}
        value={project}
        onChange={setProject}
        placeholder="Search a project"
        mono
      />
    )
  },
})

Searched.test("shows what the server found", async ({ canvas, userEvent }) => {
  await userEvent.type(canvas.getByRole("combobox"), "mobile")
  await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(2), { timeout: 3000 })
})

export const Opened = meta.story({
  render: function Opened() {
    const [branch, setBranch] = useState<string | null>(null)
    return (
      <div className="h-80">
        <Combobox
          aria-label="Branch"
          options={branches}
          value={branch}
          onChange={setBranch}
          placeholder="Choose a branch"
          defaultOpen
        />
      </div>
    )
  },
})

export const Invalid = meta.story({
  render: () => (
    <Combobox aria-label="Branch" options={branches} value={null} onChange={() => {}} invalid />
  ),
})
export const Disabled = meta.story({
  render: () => (
    <Combobox aria-label="Branch" options={branches} value="develop" onChange={() => {}} disabled />
  ),
})
