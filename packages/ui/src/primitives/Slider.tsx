import { Slider as RadixSlider } from "radix-ui"
import { cx } from "../internal/cx.ts"

export interface SliderProps {
  /** One value, or the two ends of a range. */
  readonly value: number | readonly [number, number]
  readonly onChange: (value: number | readonly [number, number]) => void
  /** Once the thumb is released: when to save. */
  readonly onCommit?: ((value: number | readonly [number, number]) => void) | undefined
  readonly min?: number | undefined
  readonly max?: number | undefined
  readonly step?: number | undefined
  /** Names the thumb; of a range, one name each. */
  readonly "aria-label": string | readonly [string, string]
  readonly "aria-describedby"?: string | undefined
  /** Written in the bubble over a thumb while it moves, and said to screen readers. */
  readonly format?: ((value: number) => string) | undefined
  /** Small marks under the track, with their words. */
  readonly marks?: ReadonlyArray<{ readonly value: number; readonly label: string }> | undefined
  readonly disabled?: boolean | undefined
  readonly className?: string | undefined
}

/**
 * A number chosen by feel between two bounds: arrows by `step`, Page Up and Down by ten, Home and
 * End to the bounds. When the exact number matters, a `NumberField` goes beside it.
 */
export const Slider = ({
  value,
  onChange,
  onCommit,
  min = 0,
  max = 100,
  step = 1,
  format = String,
  marks,
  disabled = false,
  className,
  ...aria
}: SliderProps) => {
  const range = typeof value !== "number"
  const values = range ? [...value] : [value]
  const label = aria["aria-label"]
  const given = (next: ReadonlyArray<number>) =>
    range ? ([next[0] ?? min, next[1] ?? max] as const) : (next[0] ?? min)
  return (
    <div className={cx("flex w-full flex-col gap-1.5", className)}>
      <RadixSlider.Root
        value={values}
        onValueChange={(next) => onChange(given(next))}
        onValueCommit={(next) => onCommit?.(given(next))}
        min={min}
        max={max}
        step={step}
        minStepsBetweenThumbs={range ? 1 : 0}
        disabled={disabled}
        className="relative flex h-5 w-full touch-none items-center select-none data-disabled:cursor-not-allowed data-disabled:opacity-50"
      >
        <RadixSlider.Track className="relative h-1.5 w-full grow overflow-hidden rounded-full bg-field-line">
          <RadixSlider.Range className="absolute h-full rounded-full bg-accent" />
        </RadixSlider.Track>
        {values.map((current, index) => (
          <RadixSlider.Thumb
            key={index}
            aria-label={typeof label === "string" ? label : label[index]}
            aria-describedby={aria["aria-describedby"]}
            aria-valuetext={format(current)}
            className={cx(
              "group/thumb relative block size-4 cursor-grab rounded-full border-2 border-accent bg-white shadow-sm outline-hidden",
              "transition-[box-shadow,scale] duration-fast hover:ring-4 hover:ring-focus/20 active:scale-110 active:cursor-grabbing",
              "focus-visible:ring-4 focus-visible:ring-focus/40",
            )}
          >
            <span
              aria-hidden
              className={cx(
                "pointer-events-none absolute bottom-full left-1/2 mb-2 -translate-x-1/2 scale-90 rounded-md bg-tooltip px-1.5 py-0.5 text-caption whitespace-nowrap text-tooltip-fg tabular-nums opacity-0 shadow-sm",
                "transition-[opacity,scale] duration-fast group-hover/thumb:scale-100 group-hover/thumb:opacity-100 group-focus-visible/thumb:scale-100 group-focus-visible/thumb:opacity-100 group-active/thumb:scale-100 group-active/thumb:opacity-100",
              )}
            >
              {format(current)}
            </span>
          </RadixSlider.Thumb>
        ))}
      </RadixSlider.Root>
      {marks === undefined ? null : (
        <div aria-hidden className="relative mx-2 h-4 text-caption text-tertiary">
          {marks.map((mark) => (
            <span
              key={mark.value}
              className="absolute -translate-x-1/2 whitespace-nowrap"
              style={{ left: `${((mark.value - min) / (max - min)) * 100}%` }}
            >
              {mark.label}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}
