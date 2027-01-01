import { PriorityIcon, StatusBadge } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import type { LucideIcon, Tone } from "@daive/ui/types"
import { Circle, CircleCheck, CircleDashed, CircleDot, CircleX } from "lucide-react"
import type { Issue, Priority, StateType } from "../shared/issue.ts"
import { IssuesMessages } from "../shared/messages.ts"

const STATES: Readonly<Record<StateType, { readonly tone: Tone; readonly icon: LucideIcon }>> = {
  backlog: { tone: "neutral", icon: CircleDashed },
  todo: { tone: "neutral", icon: Circle },
  started: { tone: "working", icon: CircleDot },
  done: { tone: "success", icon: CircleCheck },
  canceled: { tone: "neutral", icon: CircleX },
}

export const stateIcon = (type: StateType) => STATES[type].icon
export const stateTone = (type: StateType) => STATES[type].tone

/** Its state, in the words of its source. */
export const IssueStateBadge = ({ state }: Pick<Issue, "state">) => (
  <StatusBadge {...STATES[state.type]} label={state.name} />
)

export const IssuePriority = ({ priority }: Pick<Issue, "priority">) => {
  const t = useT(IssuesMessages)
  return <PriorityIcon priority={priority} label={t(`priority${priority}`)} />
}

export const PRIORITIES: ReadonlyArray<Priority> = [1, 2, 3, 4, 0]

/** The priorities, to choose one. */
export const usePriorityOptions = () => {
  const t = useT(IssuesMessages)
  return PRIORITIES.map((priority) => ({
    value: String(priority),
    label: t(`priority${priority}`),
  }))
}
