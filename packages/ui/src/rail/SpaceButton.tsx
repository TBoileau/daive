import { Hand, Moon } from "lucide-react"
import type { ComponentType } from "react"
import { cx } from "../internal/cx.ts"
import { useT } from "../internal/i18n.tsx"
import { ComponentsMessages } from "../messages.ts"
import { BUTTON_COLOR_FACE, buttonColorOf } from "../primitives/buttonColors.ts"
import { Spinner } from "../primitives/Spinner.tsx"
import type { LucideIcon } from "../types.ts"
import { RailButton, type RailButtonProps } from "./RailButton.tsx"

/** Nothing goes on, something does, something waits for me, all of it is paused. */
export type SpaceState = "quiet" | "working" | "waiting" | "standby"

const MARKS: Readonly<Record<SpaceState, ComponentType | null>> = {
  quiet: null,
  working: () => <Spinner size={14} />,
  waiting: () => <Hand aria-hidden className="size-3.5 text-waiting-dot" />,
  standby: () => <Moon aria-hidden className="size-3.5 text-secondary" />,
}

const WORDS = {
  quiet: null,
  working: "stateWorking",
  waiting: "waitsForMe",
  standby: "standbyOn",
} as const

export interface SpaceButtonProps extends Pick<RailButtonProps, "shortcut" | "className"> {
  readonly label: string
  readonly href: string
  readonly icon: LucideIcon
  /** A name of `BUTTON_COLORS`; violet for one that is not there. */
  readonly color?: string | null | undefined
  readonly state?: SpaceState | undefined
  /** One number, and what it counts: "3 to review". */
  readonly count?: { readonly value: number; readonly label: string } | undefined
  /** It is the one shown. */
  readonly current?: boolean | undefined
}

/**
 * A place of mine in the bar on the right: its icon on its color, one number, and where it is, as
 * a mark of its own shape and in its name.
 */
export const SpaceButton = ({
  label,
  icon: Icon,
  color,
  state = "quiet",
  count,
  ...props
}: SpaceButtonProps) => {
  const t = useT(ComponentsMessages)
  const Mark = MARKS[state]
  const word = WORDS[state]
  return (
    <RailButton
      {...props}
      label={word === null ? label : `${label}, ${t(word)}`}
      count={
        count === undefined
          ? undefined
          : { ...count, tone: state === "waiting" ? "waiting" : "accent" }
      }
      mark={Mark === null ? undefined : <Mark />}
    >
      <span
        aria-hidden
        className={cx(
          "flex size-8 items-center justify-center rounded-lg shadow-xs",
          state === "standby"
            ? "bg-sunken text-tertiary ring-1 ring-default ring-inset"
            : BUTTON_COLOR_FACE[buttonColorOf(color)],
        )}
      >
        <Icon className="size-4" />
      </span>
    </RailButton>
  )
}
