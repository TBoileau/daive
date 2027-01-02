import { Field, Input } from "@daive/ui"
import type { ReactNode } from "react"

/** A name others point at, as it is written in a file: it has a shape, and never changes. */
export const NameField = ({
  label,
  help,
  pattern,
  wrong,
  value,
  onChange,
  onBlur,
}: {
  readonly label: ReactNode
  readonly help?: ReactNode
  readonly pattern: Pick<RegExp, "test">
  /** What is said of one that has another shape. */
  readonly wrong: ReactNode
  readonly value: string
  readonly onChange: (value: string) => void
  readonly onBlur?: (() => void) | undefined
}) => (
  <Field label={label} help={help} error={value === "" || pattern.test(value) ? undefined : wrong}>
    {({ id, describedBy, invalid }) => (
      <Input
        id={id}
        aria-describedby={describedBy}
        invalid={invalid}
        className="font-mono"
        spellCheck={false}
        autoComplete="off"
        value={value}
        onChange={({ target }) => onChange(target.value)}
        onBlur={onBlur}
      />
    )}
  </Field>
)
