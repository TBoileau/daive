import { StatusBadge } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import type { LucideIcon, Tone } from "@daive/ui/types"
import {
  CircleCheck,
  CircleX,
  Eye,
  GitMerge,
  GitPullRequestClosed,
  GitPullRequestDraft,
  Layers,
  LoaderCircle,
  Wrench,
} from "lucide-react"
import { PullRequestsMessages } from "../shared/messages.ts"
import type { Check } from "../shared/pullRequest.ts"
import type { Stage } from "../shared/rules.ts"

interface Look {
  readonly tone: Tone
  readonly icon: LucideIcon
}

const STAGES: Readonly<Record<Stage, Look>> = {
  toFix: { tone: "danger", icon: Wrench },
  inReview: { tone: "waiting", icon: Eye },
  checking: { tone: "working", icon: LoaderCircle },
  stacked: { tone: "neutral", icon: Layers },
  ready: { tone: "success", icon: CircleCheck },
  draft: { tone: "neutral", icon: GitPullRequestDraft },
  merged: { tone: "working", icon: GitMerge },
  closed: { tone: "neutral", icon: GitPullRequestClosed },
}

export const StageBadge = ({ stage }: { readonly stage: Stage }) => {
  const t = useT(PullRequestsMessages)
  return <StatusBadge {...STAGES[stage]} label={t(stage)} />
}

const CHECKS = {
  passed: { tone: "success", icon: CircleCheck, words: "checkPassed" },
  failed: { tone: "danger", icon: CircleX, words: "checkFailed" },
  pending: { tone: "working", icon: LoaderCircle, words: "checkPending" },
} as const satisfies Record<Check["state"], Look & { readonly words: string }>

export const CheckBadge = ({ state }: Pick<Check, "state">) => {
  const t = useT(PullRequestsMessages)
  const { words, ...look } = CHECKS[state]
  return <StatusBadge {...look} label={t(words)} />
}

/** How much it changes: `+12 -3`. */
export const Size = ({
  additions,
  deletions,
}: {
  readonly additions: number
  readonly deletions: number
}) => (
  <span className="tabular-nums">
    <span className="text-success">+{additions}</span>{" "}
    <span className="text-danger">-{deletions}</span>
  </span>
)
