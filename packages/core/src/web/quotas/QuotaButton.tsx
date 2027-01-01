import { Popover, Ring } from "@daive/ui"
import { useFormatters, useT } from "@daive/ui/i18n/react"
import { useAtomValue } from "@effect/atom-react"
import { AsyncResult } from "effect/reactivity"
import { CoreMessages } from "../../shared/messages.ts"
import { QuotaMeters, useQuotaName } from "./QuotaMeters.tsx"
import { closestOf, quotasAtom, toneOf } from "./quotas.ts"

/** At the foot of the navigation: the limit closest to its end, and all of them on a click. */
export const QuotaButton = ({ rail }: { readonly rail: boolean }) => {
  const t = useT(CoreMessages)
  const f = useFormatters()
  const nameOf = useQuotaName()
  const closest = closestOf(
    AsyncResult.getOrElse(useAtomValue(quotasAtom), () => ({ windows: [] })).windows,
  )
  // Nothing read yet, or nothing to say: no empty ring, which would read as "0%".
  if (closest === undefined) return null
  const share = closest.used / 100
  const words = t("quotaUsed", { share: f.percent(share) })
  return (
    <Popover
      align="start"
      side="top"
      className="w-80"
      aria-label={t("quotas")}
      trigger={
        <button
          type="button"
          className="flex h-9 min-w-0 flex-1 items-center gap-2.5 rounded-lg px-2 text-small text-secondary transition-colors duration-fast hover:bg-hover hover:text-primary focus-visible:outline-2 focus-visible:outline-focus"
        >
          <Ring share={share} tone={toneOf(closest)} label={`${nameOf(closest)}: ${words}`} />
          {rail ? null : (
            <span aria-hidden className="truncate">
              {nameOf(closest)}, {words}
            </span>
          )}
        </button>
      }
    >
      <QuotaMeters />
    </Popover>
  )
}
