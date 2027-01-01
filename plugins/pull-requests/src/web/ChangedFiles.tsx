import { Changes, EmptyState, parsePatch } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { FileDiff } from "lucide-react"
import { useMemo } from "react"
import { PullRequestsMessages } from "../shared/messages.ts"
import type { ChangedFile } from "../shared/pullRequest.ts"

export const ChangedFiles = ({ files }: { readonly files: ReadonlyArray<ChangedFile> }) => {
  const t = useT(PullRequestsMessages)
  const noPatch = t("noPatch")
  const shown = useMemo(
    () =>
      files.map(({ patch, ...file }) => ({
        ...file,
        hunks: patch === null ? [] : parsePatch(patch),
        truncated: patch === null ? noPatch : undefined,
      })),
    [files, noPatch],
  )
  return files.length === 0 ? (
    <EmptyState size="section" icon={FileDiff} description={t("noChanges")} />
  ) : (
    <Changes aria-label={t("changes")} files={shown} />
  )
}
