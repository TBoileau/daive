import { useLoadable } from "@daive/sdk/web"
import { AsyncContent, EmptyState, ListSkeleton, Meter, useNow } from "@daive/ui"
import { useFormatters, useT } from "@daive/ui/i18n/react"
import { Gauge } from "lucide-react"
import { CoreMessages } from "../../shared/messages.ts"
import type { QuotaWindow } from "../../shared/quotas.ts"
import { quotasAtom } from "./quotas.ts"

/** Each limit of my Claude plan: how much is used, and when it starts again. */
export const QuotaMeters = () => {
  const t = useT(CoreMessages)
  const f = useFormatters()
  const { state, retry } = useLoadable(quotasAtom)
  return (
    <AsyncContent
      state={state}
      skeleton={<ListSkeleton rows={2} />}
      errorTitle={t("quotasUnreadable")}
      onRetry={retry}
      isEmpty={({ windows }) => windows.length === 0}
      empty={
        <EmptyState
          size="section"
          icon={Gauge}
          title={t("quotasNone")}
          description={t("quotasNoneHint")}
        />
      }
    >
      {({ windows, readAt }) => (
        <div className="flex flex-col gap-4">
          {windows.map((window) => (
            <QuotaMeter key={`${window.kind}:${window.model}`} window={window} />
          ))}
          <p className="text-small text-tertiary">{t("quotaReadAt", { time: f.time(readAt) })}</p>
        </div>
      )}
    </AsyncContent>
  )
}

/** What a limit is called. */
export const useQuotaName = () => {
  const t = useT(CoreMessages)
  return ({ kind, model }: QuotaWindow) =>
    kind === "session"
      ? t("quotaSession")
      : kind === "week"
        ? t("quotaWeek")
        : t("quotaModel", { model: model ?? "" })
}

const QuotaMeter = ({ window }: { readonly window: QuotaWindow }) => {
  const t = useT(CoreMessages)
  const f = useFormatters()
  const nameOf = useQuotaName()
  const now = useNow()
  return (
    <Meter
      value={window.used}
      max={100}
      label={nameOf(window)}
      valueText={t("quotaUsed", { share: f.percent(window.used / 100) })}
      hint={
        window.resetsAt === null
          ? undefined
          : t("quotaResets", {
              when:
                window.resetsAt - now < DAY
                  ? t("quotaAt", { time: f.time(window.resetsAt) })
                  : f.distance(window.resetsAt, now),
            })
      }
    />
  )
}

const DAY = 24 * 60 * 60 * 1000
