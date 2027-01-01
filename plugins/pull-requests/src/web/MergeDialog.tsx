import { useRun } from "@daive/sdk/web"
import { Button, Dialog, Switch, toast } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { useState } from "react"
import { PullRequestsMessages } from "../shared/messages.ts"
import type { PullRequest } from "../shared/pullRequest.ts"
import { client } from "./client.ts"

/** Says what is merged and where, before it is. */
export const MergeDialog = ({
  pull,
  stacked,
  onClose,
}: {
  readonly pull: PullRequest
  /** Those stacked on it. */
  readonly stacked: ReadonlyArray<PullRequest>
  readonly onClose: () => void
}) => {
  const t = useT(PullRequestsMessages)
  const merge = useRun(client.mutation("MergePullRequest"))
  const [moveChildren, setMoveChildren] = useState(true)
  const { id, key, place, head, branch, base } = pull
  const confirm = async () => {
    const payload = { id, head, moveChildren: moveChildren && stacked.length > 0 }
    const done = await merge.run({ payload })
    if (done === null) return
    for (const { key: child, reason } of done.value) {
      toast({ tone: "warning", title: t("unmoved", { key: child, reason }) })
    }
    onClose()
  }
  return (
    <Dialog
      open
      onOpenChange={onClose}
      title={t("mergeTitle", { key })}
      description={pull.title}
      footer={
        <>
          <Button onClick={onClose}>{t("cancel")}</Button>
          <Button variant="primary" pending={merge.pending} onClick={confirm}>
            {t("merge")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4 text-body text-secondary">
        <p>{t("mergeBody", { branch, base, place: place.slice(place.indexOf(":") + 1) })}</p>
        {stacked.length === 0 ? null : (
          <Switch
            checked={moveChildren}
            onChange={setMoveChildren}
            label={t("moveChildren", { base })}
            description={stacked.map((child) => child.key).join(", ")}
          />
        )}
      </div>
    </Dialog>
  )
}
