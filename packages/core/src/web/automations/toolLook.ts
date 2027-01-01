import type { Text } from "@daive/sdk/i18n"
import { useLoadable } from "@daive/sdk/web"
import { useText } from "@daive/ui/i18n/react"
import type { LucideIcon } from "@daive/ui/types"
import {
  Bot,
  CalendarClock,
  FileText,
  Globe,
  ListTodo,
  MessageCircle,
  Plug,
  Sparkles,
  Terminal,
  Zap,
} from "lucide-react"
import { SessionsMessages } from "../../shared/sessionsMessages.ts"
import {
  sentenceOf,
  TOOL_GROUPS,
  TOOLS,
  type Tool,
  type ToolGroup,
  ToolMessages,
} from "../../shared/tools.ts"
import { useApp } from "../shell/app.ts"
import { actionsAtom } from "./client.ts"

export const TOOL_ICONS: Readonly<Record<ToolGroup, LucideIcon>> = {
  files: FileText,
  commands: Terminal,
  web: Globe,
  delegation: Bot,
  organization: ListTodo,
  later: CalendarClock,
  me: MessageCircle,
  servers: Plug,
  claude: Sparkles,
}

const groupOf = (tool: string) =>
  TOOL_GROUPS.find((group) => (TOOLS[group] as ReadonlyArray<string>).includes(tool))

/** What a tool does, for who reads that Claude used it: one of its own, of a plugin, of Dave. */
export const useToolLook = () => {
  const text = useText()
  const { icons } = useApp()
  const { value: actions } = useLoadable(actionsAtom)
  const named = (words: Text, icon: LucideIcon) => ({ title: text(words), icon })
  return (tool: string): { readonly title: string; readonly icon: LucideIcon } => {
    const group = groupOf(tool)
    if (group !== undefined) return named(ToolMessages.text(tool as Tool), TOOL_ICONS[group])
    const [first = "", plugin = "", request] = tool.split(".")
    if (first === "daive") {
      if (request === undefined) return named(SessionsMessages.text("showsPage"), Sparkles)
      return named({ literal: sentenceOf(request) }, icons.get(plugin) ?? Sparkles)
    }
    const action = actions?.find(({ id }) => id === tool)
    return action === undefined
      ? named(SessionsMessages.text("usesTool", { tool }), Plug)
      : named(action.title, icons.get(first) ?? Zap)
  }
}
