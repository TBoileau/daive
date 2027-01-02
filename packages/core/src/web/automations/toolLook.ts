import type { Text } from "@daive/sdk/i18n"
import { useLoadable } from "@daive/sdk/web"
import { useText } from "@daive/ui/i18n/react"
import type { LucideIcon } from "@daive/ui/types"
import {
  Blocks,
  BookOpen,
  Bot,
  CalendarClock,
  CircleStop,
  FileText,
  Globe,
  ListTodo,
  MessageCircle,
  Orbit,
  Play,
  Plug,
  Search,
  Send,
  Shapes,
  Sparkles,
  Terminal,
  Zap,
} from "lucide-react"
import { SessionsMessages } from "../../shared/sessionsMessages.ts"
import { SpacesMessages } from "../../shared/spacesMessages.ts"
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

/** What every session does with the rest of Daive: `daive.launch`. */
const OWN = new Map<string, { readonly words: OwnWords; readonly icon: LucideIcon }>([
  ["find", { words: "toolFind", icon: Search }],
  ["read", { words: "toolRead", icon: BookOpen }],
  ["launch", { words: "toolLaunch", icon: Play }],
  ["tell", { words: "toolTell", icon: Send }],
  ["templates", { words: "toolTemplates", icon: Blocks }],
  ["display", { words: "toolDisplay", icon: Blocks }],
  ["draw", { words: "toolDraw", icon: Shapes }],
  ["stop", { words: "toolStop", icon: CircleStop }],
])
type OwnWords =
  | "toolFind"
  | "toolRead"
  | "toolLaunch"
  | "toolTell"
  | "toolTemplates"
  | "toolDisplay"
  | "toolDraw"
  | "toolStop"

/** What only the orchestrator of a space does: `daive.space.track`. */
const OF_SPACE: Readonly<Record<string, OfSpaceWords>> = {
  look: "toolLook",
  start: "toolStart",
  answer: "toolAnswer",
  hand_over: "toolHandOver",
  ask: "toolAsk",
  catalog: "toolCatalog",
  show: "toolShow",
  hide: "toolHide",
  track: "toolTrack",
  decided: "toolDecided",
}
type OfSpaceWords =
  | "toolLook"
  | "toolStart"
  | "toolAnswer"
  | "toolHandOver"
  | "toolAsk"
  | "toolCatalog"
  | "toolShow"
  | "toolHide"
  | "toolTrack"
  | "toolDecided"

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
      if (request === undefined) {
        const own = OWN.get(plugin)
        return own === undefined
          ? named(SessionsMessages.text("showsPage"), Sparkles)
          : named(SessionsMessages.text(own.words), own.icon)
      }
      const ofSpace = plugin === "space" ? OF_SPACE[request] : undefined
      if (ofSpace !== undefined) return named(SpacesMessages.text(ofSpace), Orbit)
      return named({ literal: sentenceOf(request) }, icons.get(plugin) ?? Sparkles)
    }
    const action = actions?.find(({ id }) => id === tool)
    return action === undefined
      ? named(SessionsMessages.text("usesTool", { tool }), Plug)
      : named(action.title, icons.get(first) ?? Zap)
  }
}
