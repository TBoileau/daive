import {
  Check,
  CircleDashed,
  CircleHelp,
  CircleStop,
  ListChecks,
  Moon,
  ShieldQuestion,
  X,
} from "lucide-react"
import { cx } from "../internal/cx.ts"
import { useT } from "../internal/i18n.tsx"
import { ComponentsMessages } from "../messages.ts"
import { Spinner } from "../primitives/Spinner.tsx"
import { TONE_DOT_TEXT, TONE_TEXT } from "../primitives/tones.ts"
import type { LucideIcon, Tone } from "../types.ts"

/** Where a piece of work is. The three `asks` wait for the person. */
export type WorkState =
  | "new"
  | "working"
  | "asksPermission"
  | "asksQuestion"
  | "asksPlan"
  | "idle"
  | "asleep"
  | "done"
  | "failed"
  | "stopped"

const LOOKS = {
  new: { word: "stateNew", icon: CircleDashed, tone: "neutral" },
  working: { word: "stateWorking", icon: null, tone: "working" },
  asksPermission: { word: "stateAsksPermission", icon: ShieldQuestion, tone: "waiting" },
  asksQuestion: { word: "stateAsksQuestion", icon: CircleHelp, tone: "waiting" },
  asksPlan: { word: "stateAsksPlan", icon: ListChecks, tone: "waiting" },
  idle: { word: "stateIdle", icon: Check, tone: "neutral" },
  asleep: { word: "stateAsleep", icon: Moon, tone: "neutral" },
  done: { word: "stateDone", icon: Check, tone: "success" },
  failed: { word: "stateFailed", icon: X, tone: "danger" },
  stopped: { word: "stateStopped", icon: CircleStop, tone: "neutral" },
} as const satisfies Record<
  WorkState,
  { readonly word: string; readonly icon: LucideIcon | null; readonly tone: Tone }
>

/** It waits for the person. */
export const asksMe = (state: WorkState): boolean => state.startsWith("asks")

export interface StateMarkProps {
  readonly state: WorkState
  /** Another word than the state's own. */
  readonly label?: string | undefined
  /** The word is for screen readers and the tooltip only. */
  readonly iconOnly?: boolean | undefined
  readonly className?: string | undefined
}

/** Where a session or a run is: its icon in its tone, and its word. */
export const StateMark = ({ state, label, iconOnly = false, className }: StateMarkProps) => {
  const t = useT(ComponentsMessages)
  const look = LOOKS[state]
  const Icon: LucideIcon | null = look.icon
  const word = label ?? t(look.word)
  return (
    <span
      title={iconOnly ? word : undefined}
      className={cx("inline-flex min-w-0 shrink-0 items-center gap-1.5 text-small", className)}
    >
      <span
        className={cx("flex size-4 shrink-0 items-center justify-center", TONE_DOT_TEXT[look.tone])}
      >
        {Icon === null ? <Spinner size={14} /> : <Icon aria-hidden className="size-4" />}
      </span>
      <span className={iconOnly ? "sr-only" : cx("truncate font-medium", TONE_TEXT[look.tone])}>
        {word}
      </span>
    </span>
  )
}
