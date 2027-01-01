import { Eye, GitMerge, ListTodo, SquareTerminal } from "lucide-react"
import preview from "../../.storybook/preview.tsx"
import { NumberTicker, Sparkline, StatCard, StatGrid } from "../../src/index.ts"
import { iconArg } from "../support/args.ts"

const meta = preview.meta({
  title: "Data display/StatCard",
  component: StatCard,
  subcomponents: { StatGrid },
  args: { label: "Open reviews", icon: Eye, tint: "sky", value: 4, hint: "1 waits for me" },
  argTypes: { icon: iconArg },
})

export const Default = meta.story({})
export const AsLink = meta.story({ args: { href: "#reviews" } })
/** Not read yet. */
export const Loading = meta.story({ args: { value: null, hint: undefined } })
export const Failed = meta.story({ args: { value: undefined, hint: undefined, failed: true } })
export const Grid = meta.story({
  render: () => (
    <StatGrid>
      <StatCard
        href="#mine"
        label="My changes"
        icon={GitMerge}
        tint="emerald"
        value={<NumberTicker value={128} />}
        hint={<Sparkline values={[3, 5, 4, 8, 6, 9, 12]} label="Up this week" />}
      />
      <StatCard label="To review" icon={Eye} tint="sky" value={0} hint="Nothing for now" />
      <StatCard label="Open issues" icon={ListTodo} tint="indigo" value={null} />
      <StatCard label="Sessions" icon={SquareTerminal} tint="amber" failed />
    </StatGrid>
  ),
})
