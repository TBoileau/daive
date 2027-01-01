import { Minus, Plus } from "lucide-react"
import { type KeyboardEvent, type ReactNode, type Ref, useState } from "react"
import { cx } from "../internal/cx.ts"
import { useFormatters, useT } from "../internal/i18n.tsx"
import { ComponentsMessages } from "../messages.ts"
import type { Size } from "../types.ts"
import { FIELD_FRAME } from "./Input.tsx"

const HEIGHTS: Readonly<Record<Size, string>> = {
  sm: "h-control-sm text-small",
  md: "h-control-md text-body",
  lg: "h-control-lg text-body",
}

export interface NumberFieldProps {
  /** `null`: nothing typed. */
  readonly value: number | null
  readonly onChange: (value: number | null) => void
  readonly min?: number | undefined
  readonly max?: number | undefined
  readonly step?: number | undefined
  /** After the number: "min", "%", "MB". */
  readonly unit?: ReactNode
  readonly size?: Size | undefined
  readonly invalid?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly id?: string | undefined
  readonly placeholder?: string | undefined
  readonly "aria-label"?: string | undefined
  readonly "aria-describedby"?: string | undefined
  readonly ref?: Ref<HTMLInputElement> | undefined
  readonly className?: string | undefined
}

/** `0.1 + 0.2` steps to `0.3`: as many decimals as the step and the value have. */
const decimalsOf = (n: number) => {
  const text = String(n)
  const exponent = text.indexOf("e-")
  if (exponent !== -1) return Number(text.slice(exponent + 2))
  return text.split(".")[1]?.length ?? 0
}

/** `value` moved by `by`, kept between the bounds, without the noise of floating point. */
export const stepped = (
  value: number | null,
  by: number,
  min = Number.NEGATIVE_INFINITY,
  max = Number.POSITIVE_INFINITY,
): number => {
  // From nothing, the first step lands on the lowest value allowed, or on zero.
  const next = value === null ? Math.max(min, Math.min(0, max)) : value + by
  const decimals = Math.max(decimalsOf(by), value === null ? 0 : decimalsOf(value))
  return Math.min(max, Math.max(min, Number(next.toFixed(Math.min(20, decimals)))))
}

/**
 * The number in `text`, `null` when it is not one. A comma is read as the language does: thousands
 * in English ("1,234"), decimals in French; where it cannot be thousands ("1,5"), decimals.
 */
export const parseTyped = (text: string, locale: string): number | null => {
  const plain = text.replace(/[\s\u00a0\u202f]/g, "")
  if (plain === "") return null
  const commaIsDecimal = new Intl.NumberFormat(locale).format(1.5).includes(",")
  const grouped = commaIsDecimal
    ? /^-?\d{1,3}(\.\d{3})+,\d*$/.test(plain)
    : /^-?\d{1,3}(,\d{3})+(\.\d*)?$/.test(plain)
  const bare = grouped ? plain.replaceAll(commaIsDecimal ? "." : ",", "") : plain
  const parsed = Number(bare.replace(",", "."))
  return Number.isFinite(parsed) ? parsed : null
}

/**
 * A number one types or steps: the arrows by `step` (Shift: ten of them), two buttons for the
 * pointer. What is typed is kept as typed, and brought inside the bounds when the field is left or its form sent.
 */
export const NumberField = ({
  value,
  onChange,
  min,
  max,
  step = 1,
  unit,
  size = "md",
  invalid = false,
  disabled = false,
  className,
  ref,
  ...props
}: NumberFieldProps) => {
  const t = useT(ComponentsMessages)
  const { locale } = useFormatters()
  // While typing: "1.", "-", "" are not numbers yet, and must not be rewritten under the caret.
  const [draft, setDraft] = useState<string | null>(null)
  const move = (by: number) => {
    setDraft(null)
    onChange(stepped(value, by, min, max))
  }
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const by = step * (event.shiftKey ? 10 : 1)
    if (event.key === "ArrowUp") move(by)
    else if (event.key === "ArrowDown") move(-by)
    else {
      // Enter sends the form: with a number inside the bounds.
      if (event.key === "Enter") commit()
      return
    }
    event.preventDefault()
  }
  const commit = () => {
    setDraft(null)
    if (value !== null) {
      const kept = stepped(value, 0, min, max)
      if (kept !== value) onChange(kept)
    }
  }
  const button = cx(
    "flex h-full w-8 shrink-0 items-center justify-center text-secondary transition-colors duration-fast",
    "not-disabled:hover:bg-hover not-disabled:hover:text-primary not-disabled:active:bg-selected disabled:text-disabled",
  )
  return (
    <div
      data-invalid={invalid ? "" : undefined}
      className={cx(
        "inline-flex w-36 items-center overflow-hidden",
        FIELD_FRAME,
        HEIGHTS[size],
        className,
      )}
    >
      {/* The arrow keys do the same from the field: the buttons are for the pointer. */}
      <button
        type="button"
        tabIndex={-1}
        aria-label={t("decrease")}
        disabled={disabled || (value !== null && min !== undefined && value <= min)}
        onClick={() => move(-step)}
        className={button}
      >
        <Minus aria-hidden className="size-3.5" />
      </button>
      <input
        ref={ref}
        type="text"
        inputMode="decimal"
        role="spinbutton"
        aria-valuenow={value ?? undefined}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-invalid={invalid || undefined}
        autoComplete="off"
        disabled={disabled}
        value={draft ?? (value === null ? "" : String(value))}
        onChange={(event) => {
          const typed = event.target.value
          setDraft(typed)
          const parsed = parseTyped(typed, locale)
          if (typed.trim() === "") onChange(null)
          else if (parsed !== null) onChange(parsed)
        }}
        onKeyDown={onKeyDown}
        onBlur={commit}
        className="h-full min-w-0 flex-1 bg-transparent text-center tabular-nums outline-hidden placeholder:text-tertiary"
        {...props}
      />
      {unit === undefined ? null : <span className="shrink-0 pr-1 text-tertiary">{unit}</span>}
      <button
        type="button"
        tabIndex={-1}
        aria-label={t("increase")}
        disabled={disabled || (value !== null && max !== undefined && value >= max)}
        onClick={() => move(step)}
        className={button}
      >
        <Plus aria-hidden className="size-3.5" />
      </button>
    </div>
  )
}
