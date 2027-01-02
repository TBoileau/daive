import { Moon, Play } from "lucide-react"
import { type ReactNode, useRef } from "react"
import { cx, focusRing } from "../internal/cx.ts"
import { useT } from "../internal/i18n.tsx"
import { present } from "../internal/present.ts"
import { useFocusKept } from "../internal/useFocusKept.ts"
import { ComponentsMessages } from "../messages.ts"
import { Banner } from "../overlay/Banner.tsx"
import { Button } from "../primitives/Button.tsx"
import type { Size } from "../types.ts"

export interface StandbySwitchProps {
  readonly on: boolean
  readonly onChange: (on: boolean) => void
  /** What runs is being paused, or started again. */
  readonly pending?: boolean | undefined
  readonly size?: Size | undefined
}

/** Pauses all of a place, and starts it again. */
export const StandbySwitch = ({ on, onChange, pending, size }: StandbySwitchProps) => {
  const t = useT(ComponentsMessages)
  return (
    <Button
      size={size}
      variant={on ? "primary" : "secondary"}
      icon={on ? Play : Moon}
      pending={pending}
      onClick={() => onChange(!on)}
    >
      {t(on ? "standbyEnd" : "standbyStart")}
    </Button>
  )
}

export interface StandbyProps extends StandbySwitchProps {
  /** Why, when it is not me who did it: "The spending limit is reached". */
  readonly reason?: ReactNode
  /** Since when: a `RelativeTime`. */
  readonly since?: ReactNode
  /** How many things happened meanwhile, and wait. */
  readonly queued?: number | undefined
  readonly children: ReactNode
  readonly className?: string | undefined
}

/** A place whose work is paused: it says so on top, and loses its colors. It can still be read. */
export const Standby = ({
  reason,
  since,
  queued = 0,
  children,
  className,
  ...control
}: StandbyProps) => {
  const t = useT(ComponentsMessages)
  const box = useRef<HTMLDivElement | null>(null)
  const keepFocus = useFocusKept(box)
  const onChange = (on: boolean) => {
    keepFocus("content")
    control.onChange(on)
  }
  return (
    <div ref={box} className={cx("flex min-w-0 flex-col gap-4", className)}>
      {control.on ? (
        <Banner
          tone="neutral"
          icon={Moon}
          actions={<StandbySwitch {...control} size="sm" onChange={onChange} />}
        >
          <span className="font-medium text-primary">{t("standbyOn")}</span>
          {present(since) ? <> {since}</> : null}
          {present(reason) ? <span className="block">{reason}</span> : null}
          <span className="block">{t("standbyQueued", { count: queued })}</span>
        </Banner>
      ) : null}
      {/* The same node in both: what is typed in it stays. */}
      <div
        data-focus="content"
        tabIndex={-1}
        data-standby={control.on ? "" : undefined}
        className={cx(
          "min-w-0 rounded-sm transition-[filter] duration-slow",
          focusRing,
          // A filter, even at rest, holds what is fixed inside: only while it is on.
          control.on && "grayscale",
        )}
      >
        {children}
      </div>
    </div>
  )
}
