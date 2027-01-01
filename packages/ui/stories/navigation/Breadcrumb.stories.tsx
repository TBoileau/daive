import preview from "../../.storybook/preview.tsx"
import { Breadcrumb } from "../../src/index.ts"

const meta = preview.meta({
  title: "Navigation/Breadcrumb",
  component: Breadcrumb,
  args: {
    steps: [
      { label: "Projects", href: "#projects" },
      { label: "team/api", href: "#projects/api" },
    ],
  },
})

export const Default = meta.story({})
