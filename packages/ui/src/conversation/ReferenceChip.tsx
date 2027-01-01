import { cx, focusRing } from "../internal/cx.ts"
import { useT } from "../internal/i18n.tsx"
import { ComponentsMessages } from "../messages.ts"
import { StateMark, type WorkState } from "../sessions/StateMark.tsx"
import type { LucideIcon } from "../types.ts"

export interface ReferenceChipProps {
  readonly icon: LucideIcon
  readonly name: string
  /** What it is, before its name for who does not see the icon: "Agent". */
  readonly kind: string
  /** Where it is, for what runs. */
  readonly state?: WorkState | undefined
  /** It was deleted, or its plugin is off. */
  readonly unavailable?: boolean | undefined
  /** Usually opens it in a `SidePane`. */
  readonly onOpen?: (() => void) | undefined
  /** Its panel is the one open. */
  readonly open?: boolean | undefined
}

/** Something of the app cited in a sentence: its icon, its name, and its state while it runs. */
export const ReferenceChip = ({
  icon: Icon,
  name,
  kind,
  state,
  unavailable = false,
  onOpen,
  open = false,
}: ReferenceChipProps) => {
  const t = useT(ComponentsMessages)
  const look = cx(
    "inline-flex h-[22px] max-w-full items-center gap-1 rounded-md px-1.5 align-middle text-caption font-medium whitespace-nowrap ring-1 ring-inset",
    unavailable
      ? "text-tertiary line-through ring-subtle"
      : "bg-neutral-soft text-primary ring-neutral-line",
  )
  const inner = (
    <>
      <Icon aria-hidden className="size-3.5 shrink-0 text-secondary" />
      <span className="sr-only">{kind} </span>
      <span className="truncate">{name}</span>
      {state === undefined || unavailable ? null : (
        <>
          {" "}
          <StateMark state={state} iconOnly />
        </>
      )}
    </>
  )
  if (unavailable || onOpen === undefined) {
    return (
      <span title={unavailable ? t("unavailable") : undefined} className={look}>
        {inner}
        {unavailable ? <span className="sr-only"> {t("unavailable")}</span> : null}
      </span>
    )
  }
  return (
    <button
      type="button"
      aria-expanded={open}
      onClick={onOpen}
      className={cx(
        look,
        "transition-colors duration-fast hover:bg-hover hover:ring-strong aria-expanded:bg-selected",
        focusRing,
      )}
    >
      {inner}
    </button>
  )
}
