import { RunMenu, useRun } from "@daive/sdk/web"
import { Button, type Size } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { GitMerge, RotateCw } from "lucide-react"
import { useState } from "react"
import { BLOCK_WORDS } from "../shared/blockWords.ts"
import { PullRequestsMessages } from "../shared/messages.ts"
import { type PullRequest, titleOf } from "../shared/pullRequest.ts"
import { blocksOf, childrenOf, mayReview, rerunnable } from "../shared/rules.ts"
import { itemOf } from "../shared/store.ts"
import { client } from "./client.ts"
import { MergeDialog } from "./MergeDialog.tsx"
import { ReviewDialog } from "./ReviewDialog.tsx"

/** Runs something on it, reviews it and merges it, each asked first: the same wherever it is shown. */
export const PullButtons = ({
  pull,
  all,
  size,
}: {
  readonly pull: PullRequest
  /** Those it may be stacked with. */
  readonly all: ReadonlyArray<PullRequest>
  readonly size?: Extract<Size, "sm" | "md"> | undefined
}) => {
  const t = useT(PullRequestsMessages)
  const [dialog, setDialog] = useState<"review" | "merge" | null>(null)
  const close = () => setDialog(null)
  const [block] = blocksOf(pull, all)
  return (
    <>
      <RunMenu size={size} variant="secondary" item={{ ...itemOf(pull), title: titleOf(pull) }} />
      {!mayReview(pull) ? null : (
        <Button size={size} onClick={() => setDialog("review")}>
          {t("review")}
        </Button>
      )}
      {pull.state !== "open" ? null : (
        <Button
          size={size}
          variant="primary"
          icon={GitMerge}
          disabledReason={block === undefined ? undefined : t(BLOCK_WORDS[block])}
          onClick={() => setDialog("merge")}
        >
          {t("merge")}
        </Button>
      )}
      {dialog === "review" ? <ReviewDialog pull={pull} onClose={close} /> : null}
      {dialog === "merge" ? (
        <MergeDialog pull={pull} stacked={childrenOf(pull, all)} onClose={close} />
      ) : null}
    </>
  )
}

/** Nothing when no check that failed can run again from here. */
export const RerunButton = ({ pull }: { readonly pull: PullRequest }) => {
  const t = useT(PullRequestsMessages)
  const rerun = useRun(client.mutation("RerunChecks"))
  return rerunnable(pull).length === 0 ? null : (
    <Button
      size="sm"
      icon={RotateCw}
      pending={rerun.pending}
      onClick={() => void rerun.run({ payload: { id: pull.id } })}
    >
      {t("rerun")}
    </Button>
  )
}
