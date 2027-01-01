import { useState } from "react"
import { expect } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { Input, PreferenceCard, PreferenceRow, SegmentedControl, Switch } from "../../src/index.ts"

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
/** For what needs the whole width. */
export const Below = meta.story({
  args: { layout: "below", control: <Input aria-label="Address" className="w-full" /> },
})

Below.test("keeps the control right under its text", async ({ canvas }) => {
  const help = canvas.getByText("When something waits for an answer.").getBoundingClientRect()
  const field = canvas.getByRole("textbox").getBoundingClientRect()
  await expect(field.top - help.bottom).toBeLessThan(24)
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
