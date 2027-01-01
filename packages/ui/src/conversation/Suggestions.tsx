import { cx, focusRing } from "../internal/cx.ts"
import { useT } from "../internal/i18n.tsx"
import { ComponentsMessages } from "../messages.ts"
import type { LucideIcon } from "../types.ts"

export interface Suggestion {
  readonly key: string
  readonly label: string
  readonly icon?: LucideIcon | undefined
}

export interface SuggestionsProps {
  readonly items: ReadonlyArray<Suggestion>
  readonly onPick: (item: Suggestion) => void
  readonly "aria-label"?: string | undefined
  readonly className?: string | undefined
}

/** What one could say next, one click away. */
export const Suggestions = ({ items, onPick, className, ...aria }: SuggestionsProps) => {
  const t = useT(ComponentsMessages)
  return (
    <ul
      aria-label={aria["aria-label"] ?? t("suggestions")}
      className={cx("stagger flex flex-wrap gap-2", className)}
    >
      {items.map((item) => {
        const Icon = item.icon
        return (
          <li key={item.key} className="min-w-0">
            <button
              type="button"
              onClick={() => onPick(item)}
              className={cx(
                "flex h-control-md max-w-full items-center gap-2 rounded-full border border-field-line bg-field px-3 text-body text-secondary shadow-xs",
                "transition-[border-color,color,translate,box-shadow] duration-fast hover:border-accent hover:text-primary hover:shadow-sm motion-safe:hover:-translate-y-px",
                focusRing,
              )}
            >
              {Icon ? <Icon aria-hidden className="size-3.5 shrink-0 text-accent" /> : null}
              <span className="truncate">{item.label}</span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
