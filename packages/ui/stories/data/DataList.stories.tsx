import preview from "../../.storybook/preview.tsx"
import { DataList, KeyValueGrid } from "../../src/index.ts"

const meta = preview.meta({
  title: "Data display/DataList",
  component: DataList,
  subcomponents: { KeyValueGrid },
  args: {
    items: [
      { key: "Account", value: "Ada Lovelace (ada)", tone: "ok" },
      { key: "Scopes", value: "read_api, read_repository", mono: true, tone: "warn" },
      { key: "Expires", value: "in 12 days" },
      {
        key: "Pipeline",
        value: "Failed",
        tone: "danger",
        source: <span className="text-caption text-tertiary">from team/api!42</span>,
      },
    ],
  },
})

export const Columns = meta.story({})
export const Divided = meta.story({ args: { divided: true } })
export const Stacked = meta.story({ args: { layout: "stacked" } })

/** Values passed to something, and what came out of it. */
export const Grid = meta.story({
  render: () => (
    <div className="flex flex-col gap-4">
      <KeyValueGrid
        aria-label="Inputs"
        items={[
          { key: "branch", value: "feat/login-redirect" },
          { key: "scope", value: "unit" },
        ]}
      />
      <KeyValueGrid aria-label="Outputs" tone="output" items={[{ key: "ready", value: "true" }]} />
    </div>
  ),
})
