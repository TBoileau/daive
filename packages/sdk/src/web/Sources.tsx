import { Banner, SyncStatus, useNow } from "@daive/ui"
import { useFormatters, useT, useText } from "@daive/ui/i18n/react"
import type { SourceStatus } from "../plugin/index.ts"
import { SdkMessages } from "./messages.ts"

interface SourcesProps {
  readonly sources: ReadonlyArray<SourceStatus>
}

/** When the sources were read, the one read longest ago, and a button to read them now. */
export const SourcesFreshness = ({
  sources,
  pending,
  onRefresh,
}: SourcesProps & { readonly pending: boolean; readonly onRefresh: () => void }) => {
  const t = useT(SdkMessages)
  const f = useFormatters()
  const now = useNow()
  const readAt = Math.min(...sources.map((source) => source.readAt ?? Number.POSITIVE_INFINITY))
  if (!Number.isFinite(readAt)) return null
  return (
    <SyncStatus
      tone={pending ? "working" : "neutral"}
      label={t("readAt", { when: f.relativeTime(readAt, Math.max(now, readAt)) })}
      onRefresh={onRefresh}
    />
  )
}

/** The sources that do not answer, and how old what they gave is. */
export const SourceProblems = ({ sources }: SourcesProps) => {
  const t = useT(SdkMessages)
  const text = useText()
  const f = useFormatters()
  const now = useNow()
  return sources.map(({ id, name, problem, readAt }) =>
    problem === null ? null : (
      <Banner key={id} tone="warning">
        {t("sourceFails", { source: text(name), reason: text(problem) })}{" "}
        {readAt === null
          ? null
          : t("sourceKept", { when: f.relativeTime(readAt, Math.max(now, readAt)) })}
      </Banner>
    ),
  )
}
