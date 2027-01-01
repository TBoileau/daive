import { StatusBadge } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import type { LucideIcon, Tone } from "@daive/ui/types"
import {
  CircleCheck,
  CircleDashed,
  CircleHelp,
  CircleSlash,
  CircleX,
  LoaderCircle,
  TriangleAlert,
  Zap,
} from "lucide-react"
import { type Run, type Trigger, waitingIn } from "../../shared/automations.ts"
import { AutomationsMessages } from "../../shared/automationsMessages.ts"

interface Look {
  readonly tone: Tone
  readonly icon: LucideIcon
  readonly words: "runRunning" | "runWaiting" | "runDone" | "runFailed" | "runStopped"
}

const RUNS = {
  running: { tone: "working", icon: LoaderCircle, words: "runRunning" },
  waiting: { tone: "waiting", icon: CircleHelp, words: "runWaiting" },
  done: { tone: "success", icon: CircleCheck, words: "runDone" },
  failed: { tone: "danger", icon: CircleX, words: "runFailed" },
  stopped: { tone: "neutral", icon: CircleSlash, words: "runStopped" },
} as const satisfies Record<Run["status"] | "waiting", Look>

export const RunBadge = ({ run }: { readonly run: Run }) => {
  const t = useT(AutomationsMessages)
  const { words, ...look } = RUNS[waitingIn(run).length > 0 ? "waiting" : run.status]
  return <StatusBadge {...look} label={t(words)} />
}

const TRIGGERS = {
  on: { tone: "success", icon: Zap, words: "triggerOn" },
  off: { tone: "neutral", icon: CircleDashed, words: "triggerOff" },
  changed: { tone: "warning", icon: TriangleAlert, words: "triggerChanged" },
} as const

/** Whether it starts by itself; nothing for one that never does. */
export const TriggerBadge = ({ trigger }: { readonly trigger: Trigger }) => {
  const t = useT(AutomationsMessages)
  if (trigger === "none") return null
  const { words, ...look } = TRIGGERS[trigger]
  return <StatusBadge {...look} label={t(words)} />
}

/** A link in the details of a page. */
export const Link = ({ href, children }: { readonly href: string; readonly children: string }) => (
  <a
    className="text-link underline decoration-link-line hover:decoration-link-line-hover"
    href={href}
  >
    {children}
  </a>
)
