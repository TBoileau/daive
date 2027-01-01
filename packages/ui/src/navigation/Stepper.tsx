import { Check, TriangleAlert } from "lucide-react"
import type { ReactNode } from "react"
import { cx, focusRing } from "../internal/cx.ts"
import { useT } from "../internal/i18n.tsx"
import { ComponentsMessages } from "../messages.ts"

export interface StepperStep {
  readonly id: string
  readonly title: ReactNode
  readonly description?: ReactNode
  /** Passed, but something in it is to fix. */
  readonly error?: boolean | undefined
}

export interface StepperProps {
  readonly steps: ReadonlyArray<StepperStep>
  /** The index of the step under way, from 0; the number of steps once all are done. */
  readonly current: number
  /** Goes back to a step already passed; without it the steps are only read. */
  readonly onSelect?: ((index: number) => void) | undefined
  readonly orientation?: "horizontal" | "vertical" | undefined
  readonly "aria-label": string
  readonly className?: string | undefined
}

/** Where one is in a path of a few steps: done, under way, to come. */
export const Stepper = ({
  steps,
  current,
  onSelect,
  orientation = "horizontal",
  className,
  ...aria
}: StepperProps) => {
  const t = useT(ComponentsMessages)
  const across = orientation === "horizontal"
  return (
    <ol
      aria-label={aria["aria-label"]}
      className={cx("flex", across ? "w-full items-start" : "flex-col", className)}
    >
      {steps.map((step, index) => {
        const done = index < current
        const now = index === current
        const last = index === steps.length - 1
        const mark = (
          <span
            aria-hidden
            className={cx(
              "relative z-10 flex size-7 shrink-0 items-center justify-center rounded-full text-small font-semibold tabular-nums transition-[background-color,color,box-shadow] duration-slow",
              step.error === true
                ? "bg-danger-soft text-danger ring-1 ring-danger-line"
                : done
                  ? "bg-accent text-accent-fg"
                  : now
                    ? "bg-raised text-accent ring-2 ring-accent"
                    : "bg-raised text-tertiary ring-1 ring-strong",
            )}
          >
            {step.error === true ? (
              <TriangleAlert className="size-3.5" />
            ) : done ? (
              <Check className="size-4 animate-pop-in" />
            ) : (
              index + 1
            )}
          </span>
        )
        const words = (
          <span
            className={cx(
              "flex min-w-0 flex-col",
              across ? "w-full items-center text-center" : "pt-1",
            )}
          >
            <span
              className={cx(
                "text-body font-medium",
                across && "max-w-full px-1 break-words max-sm:text-small",
                now ? "text-primary" : "text-secondary",
              )}
            >
              {step.title}
              <span className="sr-only">
                {step.error === true
                  ? `, ${t("stepError")}`
                  : done
                    ? `, ${t("stepComplete")}`
                    : now
                      ? `, ${t("stepCurrent")}`
                      : ""}
              </span>
            </span>
            {step.description === undefined ? null : (
              <span className="text-small text-secondary">{step.description}</span>
            )}
          </span>
        )
        const look = cx(
          "flex min-w-0 rounded-lg text-left",
          across ? "w-full flex-col items-center gap-2" : "items-start gap-3",
        )
        return (
          <li
            key={step.id}
            aria-current={now ? "step" : undefined}
            className={cx(
              "relative",
              across ? "flex min-w-0 flex-1 justify-center" : "pb-6 last:pb-0",
            )}
          >
            {last ? null : (
              <span
                aria-hidden
                className={cx(
                  "absolute overflow-hidden bg-strong",
                  across
                    ? "top-3.5 left-[calc(50%+18px)] h-px w-[calc(100%-36px)]"
                    : "top-8 bottom-1 left-3.5 w-px",
                )}
              >
                <span
                  className={cx(
                    "absolute inset-0 bg-accent transition-[scale] duration-deliberate ease-out",
                    across ? "origin-left" : "origin-top",
                    done ? "scale-100" : across ? "scale-x-0" : "scale-y-0",
                  )}
                />
              </span>
            )}
            {onSelect !== undefined && done ? (
              <button
                type="button"
                onClick={() => onSelect(index)}
                className={cx(look, "transition-opacity duration-fast hover:opacity-80", focusRing)}
              >
                {mark}
                {words}
              </button>
            ) : (
              <span className={look}>
                {mark}
                {words}
              </span>
            )}
          </li>
        )
      })}
    </ol>
  )
}
