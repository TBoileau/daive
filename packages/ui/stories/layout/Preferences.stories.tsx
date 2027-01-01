import { useState } from "react"
import preview from "../../.storybook/preview.tsx"
import { PreferenceCard, PreferenceRow, SegmentedControl, Switch } from "../../src/index.ts"

const meta = preview.meta({
  title: "Layout/PreferenceRow",
  component: PreferenceRow,
  subcomponents: { PreferenceCard },
  args: { title: "Notifications", description: "When something waits for an answer." },
  parameters: { controls: { exclude: ["control", "note"] } },
  decorators: [
    (Story) => (
      <div className="max-w-2xl">
        <Story />
      </div>
    ),
  ],
})

export const Single = meta.story({
  args: { control: <Switch checked onChange={() => {}} label="Notifications" labelHidden /> },
})
export const Group = meta.story({
  render: function Group() {
    const [on, setOn] = useState(true)
    const [theme, setTheme] = useState("system")
    return (
      <PreferenceCard>
        <PreferenceRow
          title="Notifications"
          description="When something waits for an answer."
          control={<Switch checked={on} onChange={setOn} label="Notifications" labelHidden />}
        />
        <PreferenceRow
          title="Theme"
          control={
            <SegmentedControl
              aria-label="Theme"
              size="sm"
              value={theme}
              onChange={setTheme}
              options={[
                { value: "light", label: "Light" },
                { value: "dark", label: "Dark" },
                { value: "system", label: "System" },
              ]}
            />
          }
        />
      </PreferenceCard>
    )
  },
})
