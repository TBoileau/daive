import { type KeyboardEvent, useId, useRef, useState } from "react"
import { cx } from "../internal/cx.ts"
import { useT } from "../internal/i18n.tsx"
import { isComposing } from "../internal/isComposing.ts"
import { ComponentsMessages } from "../messages.ts"
import { Chip } from "./Chip.tsx"
import { FIELD_FRAME } from "./Input.tsx"

export interface TagsInputProps {
  readonly value: ReadonlyArray<string>
  readonly onChange: (value: ReadonlyArray<string>) => void
  readonly placeholder?: string | undefined
  /** Refuses a tag: the words stay in the field. Empty ones and doubles are always refused. */
  readonly accepts?: ((tag: string) => boolean) | undefined
  readonly invalid?: boolean | undefined
  readonly disabled?: boolean | undefined
  readonly id?: string | undefined
  readonly "aria-label"?: string | undefined
  readonly "aria-describedby"?: string | undefined
  readonly className?: string | undefined
}

/**
 * Free words as chips (labels, branches, addresses): Enter, a comma or leaving the field adds,
 * Backspace in an empty field removes the last one, a pasted list adds them all.
 */
export const TagsInput = ({
  value,
  onChange,
  placeholder,
  accepts,
  invalid = false,
  disabled = false,
  id,
  className,
  ...aria
}: TagsInputProps) => {
  const t = useT(ComponentsMessages)
  const hintId = useId()
  const field = useRef<HTMLInputElement | null>(null)
  const [typed, setTyped] = useState("")
  const [said, setSaid] = useState("")

  const add = (text: string) => {
    const next = [...value]
    const kept: string[] = []
    for (const part of text.split(/[,\n\t]/)) {
      const tag = part.trim()
      if (tag === "" || next.includes(tag)) continue
      if (accepts !== undefined && !accepts(tag)) kept.push(tag)
      else next.push(tag)
    }
    if (next.length > value.length) {
      onChange(next)
      setSaid(t("tagAdded", { value: next.slice(value.length).join(", ") }))
    }
    setTyped(kept.join(", "))
  }
  const remove = (tag: string) => {
    onChange(value.filter((one) => one !== tag))
    setSaid(t("tagRemoved", { value: tag }))
    field.current?.focus()
  }
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    // Enter that ends a composition (an accent, a kana) belongs to the input method.
    if (isComposing(event)) return
    if ((event.key === "Enter" && typed.trim() !== "") || event.key === ",") {
      event.preventDefault()
      add(typed)
    } else if (event.key === "Backspace" && typed === "" && !event.repeat) {
      const last = value.at(-1)
      if (last !== undefined) remove(last)
    }
  }
  return (
    <div
      data-invalid={invalid ? "" : undefined}
      aria-disabled={disabled || undefined}
      className={cx(
        "flex min-h-control-md w-full flex-wrap items-center gap-1 px-1.5 py-1 text-body",
        FIELD_FRAME,
        className,
      )}
    >
      {value.map((tag) => (
        <Chip
          key={tag}
          {...(disabled
            ? {}
            : { onRemove: () => remove(tag), removeLabel: t("removeValue", { value: tag }) })}
        >
          {tag}
        </Chip>
      ))}
      <input
        ref={field}
        id={id}
        value={typed}
        disabled={disabled}
        aria-label={aria["aria-label"]}
        aria-invalid={invalid || undefined}
        aria-describedby={[aria["aria-describedby"], hintId].filter(Boolean).join(" ")}
        autoComplete="off"
        placeholder={value.length === 0 ? placeholder : undefined}
        onChange={(event) => {
          // One more comma (a virtual keyboard, a fill): each part is a tag. Not the commas of
          // what was refused, while it is being corrected.
          const next = event.target.value
          if (next.split(",").length > typed.split(",").length) add(next)
          else setTyped(next)
        }}
        onPaste={(event) => {
          const text = event.clipboardData.getData("text")
          if (!/[,\n\t]/.test(text)) return
          // The field itself would lose the line breaks.
          event.preventDefault()
          const { selectionStart, selectionEnd } = event.currentTarget
          const before = typed.slice(0, selectionStart ?? typed.length)
          const after = typed.slice(selectionEnd ?? typed.length)
          add(`${before}${text}${after}`)
        }}
        onKeyDown={onKeyDown}
        onBlur={() => add(typed)}
        className="h-5 min-w-24 flex-1 bg-transparent px-1 outline-hidden placeholder:text-tertiary"
      />
      <span id={hintId} className="sr-only">
        {t("tagsHint")}
      </span>
      <span role="status" className="sr-only">
        {said}
      </span>
    </div>
  )
}
