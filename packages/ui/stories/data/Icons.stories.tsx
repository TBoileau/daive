import { Bot, FileText, GitMerge, MessagesSquare, Workflow } from "lucide-react"
import preview from "../../.storybook/preview.tsx"
import { KindIcon, PriorityIcon } from "../../src/index.ts"
import { iconArg } from "../support/args.ts"
import { Specimens } from "../support/Hold.tsx"

const meta = preview.meta({
  title: "Data display/KindIcon",
  component: KindIcon,
  subcomponents: { PriorityIcon },
  args: { icon: GitMerge, tint: "violet", size: 32, label: "Merge request" },
  argTypes: { icon: iconArg },
})

/** What a thing is, by its icon and its tint. */
export const Default = meta.story({})
export const Kinds = meta.story({
  render: () => (
    <div className="flex items-end gap-3">
      <KindIcon icon={MessagesSquare} tint="emerald" size={36} label="Conversation" />
      <KindIcon icon={GitMerge} tint="violet" size={32} label="Merge request" />
      <KindIcon icon={Workflow} tint="sky" size={28} label="Pipeline" />
      <KindIcon icon={FileText} tint="zinc" size={24} label="Document" />
      <KindIcon icon={Bot} tint="fuchsia" size={20} label="Agent" />
      <KindIcon icon={Bot} tint="amber" size={16} label="Helper" />
    </div>
  ),
})
export const Priorities = meta.story({
  render: () => (
    <Specimens
      items={["No priority", "Urgent", "High", "Medium", "Low"].map((label, priority) => [
        label,
        <PriorityIcon key={label} priority={priority} label={label} />,
      ])}
    />
  ),
})
