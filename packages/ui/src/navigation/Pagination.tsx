import { ChevronLeft, ChevronRight } from "lucide-react"
import { cx, focusRing } from "../internal/cx.ts"
import { useT } from "../internal/i18n.tsx"
import { ComponentsMessages } from "../messages.ts"
import { IconButton } from "../primitives/IconButton.tsx"

export interface PaginationProps {
  /** From 1. */
  readonly page: number
  readonly pageCount: number
  readonly onChange: (page: number) => void
  /** With both, "21 to 40 of 134" on the left. */
  readonly pageSize?: number | undefined
  readonly total?: number | undefined
  readonly className?: string | undefined
}

/**
 * The pages to offer, `null` where some are skipped: the first, the last, the current one and its
 * neighbours. Always as many places once there are enough pages, so that the arrows never move.
 */
export const pagesShown = (page: number, count: number): ReadonlyArray<number | null> => {
  const all = Array.from({ length: count }, (_, index) => index + 1)
  if (count <= 7) return all
  if (page <= 4) return [...all.slice(0, 5), null, count]
  if (page >= count - 3) return [1, null, ...all.slice(count - 5)]
  return [1, null, page - 1, page, page + 1, null, count]
}

/** From page to page of a long list. */
export const Pagination = ({
  page: given,
  pageCount,
  onChange,
  pageSize,
  total,
  className,
}: PaginationProps) => {
  const t = useT(ComponentsMessages)
  // A filter may leave fewer pages than the one asked for.
  const page = Math.min(Math.max(1, given), Math.max(1, pageCount))
  return (
    <div className={cx("flex flex-wrap items-center justify-between gap-3", className)}>
      {pageSize === undefined || total === undefined ? null : (
        <p role="status" className="text-small text-secondary tabular-nums">
          {t("pageRange", {
            from: total === 0 ? 0 : (page - 1) * pageSize + 1,
            to: Math.min(total, page * pageSize),
            total,
          })}
        </p>
      )}
      <nav aria-label={t("pagination")} className="flex flex-wrap items-center gap-1">
        <IconButton
          icon={ChevronLeft}
          label={t("previousPage")}
          aria-disabled={page <= 1}
          onClick={() => onChange(page - 1)}
        />
        {pagesShown(page, pageCount).map((n, index) =>
          n === null ? (
            <span
              key={`gap-${index}`}
              aria-hidden
              className="flex size-control-md items-center justify-center text-tertiary"
            >
              …
            </span>
          ) : (
            <button
              key={n}
              type="button"
              aria-label={t("pageNumber", { n })}
              aria-current={n === page ? "page" : undefined}
              onClick={() => onChange(n)}
              className={cx(
                "flex h-control-md min-w-control-md items-center justify-center rounded-lg px-1.5 text-body tabular-nums transition-colors duration-fast",
                n === page
                  ? "bg-selected font-semibold text-accent ring-1 ring-working-line ring-inset"
                  : "text-secondary hover:bg-hover hover:text-primary",
                focusRing,
              )}
            >
              {n}
            </button>
          ),
        )}
        <IconButton
          icon={ChevronRight}
          label={t("nextPage")}
          aria-disabled={page >= pageCount}
          onClick={() => onChange(page + 1)}
        />
      </nav>
    </div>
  )
}
