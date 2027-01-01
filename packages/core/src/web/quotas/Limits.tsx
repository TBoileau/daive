import { useLoadable } from "@daive/sdk/web"
import {
  AsyncContent,
  Button,
  EmptyState,
  LimitButton,
  LimitsPanel,
  type LimitsPanelProps,
  ListSkeleton,
  Popover,
  useNow,
} from "@daive/ui"
import { useFormatters, useT } from "@daive/ui/i18n/react"
import { Gauge, Settings } from "lucide-react"
import { useState } from "react"
import { CoreMessages } from "../../shared/messages.ts"
import type { Quotas, QuotaWindow } from "../../shared/quotas.ts"
import { drawnOf, elapsedOf, quotasAtom, reachedAt } from "./quotas.ts"

const DAY = 24 * 60 * 60 * 1000

/** The limits in words, and what to know of them: the first one used up at this pace. */
export const useDrawnLimits = ({ windows, readAt }: Quotas) => {
  const t = useT(CoreMessages)
  const f = useFormatters()
  const now = useNow()
  const nameOf = ({ kind, model }: QuotaWindow) =>
    kind === "session"
      ? t("quotaSession")
      : kind === "week"
        ? t("quotaWeek")
        : t("quotaModel", { model: model ?? "" })
  const when = (at: number) =>
    at - now < DAY ? t("quotaAt", { time: f.time(at) }) : f.distance(at, now)
  const [first] = windows
    .flatMap((window) => {
      const at = reachedAt(window, now)
      return at === null ? [] : [{ window, at }]
    })
    .toSorted((a, b) => a.at - b.at)
  return {
    windows: windows.map((window) => ({
      key: `${window.kind}:${window.model}`,
      label: nameOf(window),
      share: window.used / 100,
      elapsed: elapsedOf(window, now),
      resets:
        window.resetsAt === null ? undefined : t("quotaResets", { when: when(window.resetsAt) }),
    })),
    note:
      first === undefined
        ? t("quotaReadAt", { time: f.time(readAt) })
        : t("quotaPace", { limit: nameOf(first.window), when: when(first.at) }),
  }
}

/** Each limit of my Claude plan: how much is used, and when it starts again. */
export const Limits = ({ onLeave }: { readonly onLeave?: () => void }) => {
  const t = useT(CoreMessages)
  const { state, retry } = useLoadable(quotasAtom)
  return (
    <AsyncContent
      state={state}
      skeleton={
        <div className="p-4">
          <ListSkeleton rows={2} />
        </div>
      }
      errorTitle={t("quotasUnreadable")}
      onRetry={retry}
      isEmpty={({ windows }) => windows.length === 0}
      empty={
        <EmptyState
          size="section"
          framed={false}
          icon={Gauge}
          title={t("quotasNone")}
          description={t("quotasNoneHint")}
        />
      }
    >
      {(quotas) => (
        <Drawn
          quotas={quotas}
          actions={
            onLeave === undefined ? undefined : (
              <Button
                size="sm"
                variant="ghost"
                icon={Settings}
                href="/settings/limits"
                onClick={onLeave}
              >
                {t("quotasOpen")}
              </Button>
            )
          }
        />
      )}
    </AsyncContent>
  )
}

const Drawn = ({
  quotas,
  actions,
}: {
  readonly quotas: Quotas
  readonly actions: LimitsPanelProps["actions"]
}) => {
  const t = useT(CoreMessages)
  return <LimitsPanel title={t("quotas")} {...useDrawnLimits(quotas)} actions={actions} />
}

/** In the bar on the right: the week as a ring, and every limit on a click. */
export const LimitsButton = () => {
  const t = useT(CoreMessages)
  const { value } = useLoadable(quotasAtom)
  const [shown, setShown] = useState(false)
  const windows = value?.windows ?? []
  const drawn = drawnOf(windows)
  // No limit: a plan without any, or an API key.
  if (value !== undefined && drawn === undefined) return null
  return (
    <Popover
      focusPanel
      side="left"
      align="end"
      className="w-96 p-0!"
      aria-label={t("quotas")}
      open={shown}
      onOpenChange={setShown}
      trigger={
        <LimitButton
          label={t("quotas")}
          share={drawn === undefined ? null : drawn.used / 100}
          others={
            Math.max(0, ...windows.filter((one) => one !== drawn).map(({ used }) => used)) / 100
          }
        />
      }
    >
      <Limits onLeave={() => setShown(false)} />
    </Popover>
  )
}
