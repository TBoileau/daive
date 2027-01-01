import { runnablesAtom, useLoadable } from "@daive/sdk/web"
import { actionIconOf, StatusBadge } from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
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
import type { Listening, RunSummary } from "../../shared/automations.ts"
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
} as const satisfies Record<RunSummary["status"] | "waiting", Look>

export const RunBadge = ({ status, waits }: Pick<RunSummary, "status" | "waits">) => {
  const t = useT(AutomationsMessages)
  const { words, ...look } = RUNS[waits ? "waiting" : status]
  return <StatusBadge {...look} label={t(words)} />
}

const LISTENING = {
  on: { tone: "success", icon: Zap, words: "listening" },
  off: { tone: "neutral", icon: CircleDashed, words: "turnedOff" },
  changed: { tone: "warning", icon: TriangleAlert, words: "turnedOffChanged" },
} as const satisfies Record<Listening, object>

/** Whether a hook listens, on this computer. */
export const ListeningBadge = ({ listening }: { readonly listening: Listening }) => {
  const t = useT(AutomationsMessages)
  const { words, ...look } = LISTENING[listening]
  return <StatusBadge {...look} label={t(words)} />
}

/** The icon of what ran, or of what may: that of its kind. */
export const useKindLook = () => {
  const text = useText()
  const { value } = useLoadable(runnablesAtom)
  return (kind: string) => {
    const known = value?.kinds.find(({ id }) => id === kind)
    return { name: known === undefined ? kind : text(known.name), icon: actionIconOf(known?.icon) }
  }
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
