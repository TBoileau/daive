import { Bell, Play, Settings, Zap } from "lucide-react"
import { expect, fn } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { TabPanel, Tabs } from "../../src/index.ts"
import { Hold } from "../support/Hold.tsx"

const meta = preview.meta({
  title: "Navigation/Tabs",
  component: Tabs,
  subcomponents: { TabPanel },
  args: {
    "aria-label": "Change",
    value: "overview",
    onChange: fn(),
    items: [
      { value: "overview", label: "Overview" },
      { value: "changes", label: "Changes", count: 4 },
      { value: "runs", label: "Runs", icon: Play },
    ],
  },
  render: (args) => (
    <Hold initial={args.value}>
      {(value, set) => (
        <Tabs
          {...args}
          value={value}
          onChange={(next) => {
            set(next)
            args.onChange?.(next)
          }}
        >
          {args.items.map((item) => (
            <TabPanel key={item.value} value={item.value}>
              <p className="py-4 text-body text-secondary">{`What is in ${item.value}`}</p>
            </TabPanel>
          ))}
        </Tabs>
      )}
    </Hold>
  ),
})

/** The line under the tab slides to the next one. */
export const Horizontal = meta.story({})

Horizontal.test("shows the panel of the tab picked", async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("tab", { name: /Changes/ }))
  await expect(canvas.getByRole("tabpanel")).toHaveTextContent("What is in changes")
  await userEvent.keyboard("{ArrowRight}")
  await expect(await canvas.findByText("What is in runs")).toBeVisible()
})

export const Vertical = meta.story({
  args: {
    orientation: "vertical",
    value: "general",
    items: [
      { value: "general", label: "General", icon: Settings },
      { value: "notifications", label: "Notifications", icon: Bell, count: 2 },
      { value: "plugins", label: "Plugins", icon: Zap, separatorBefore: true },
    ],
  },
})

/** Each tab is a page: links, with no panel. */
export const AsLinks = meta.story({
  args: {
    onChange: undefined,
    items: [
      { value: "overview", label: "Overview", href: "#overview" },
      { value: "changes", label: "Changes", href: "#changes" },
    ],
  },
  render: (args) => <Tabs {...args} />,
})
