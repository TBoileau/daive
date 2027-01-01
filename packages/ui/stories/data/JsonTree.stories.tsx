import preview from "../../.storybook/preview.tsx"
import { JsonTree } from "../../src/index.ts"

const meta = preview.meta({
  title: "Data display/JsonTree",
  component: JsonTree,
  args: {
    label: "answer",
    openTo: 2,
    value: {
      id: 42,
      title: "Fix the redirect",
      draft: false,
      author: { name: "Ada", roles: ["owner", "reviewer"] },
      mergedAt: null,
    },
  },
})

export const Default = meta.story({})
export const Folded = meta.story({ args: { openTo: 0 } })
export const Plain = meta.story({ args: { value: "a word" } })
