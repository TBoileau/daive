import { ArrowUp, Square } from "lucide-react"
import { type FormEvent, type KeyboardEvent, type ReactNode, type Ref, useRef } from "react"
import { cx } from "../internal/cx.ts"
import { useT } from "../internal/i18n.tsx"
import { isComposing } from "../internal/isComposing.ts"
import { present } from "../internal/present.ts"
import { useMergedRefs } from "../internal/useMergedRefs.ts"
import { ComponentsMessages } from "../messages.ts"
import { IconButton } from "../primitives/IconButton.tsx"

export interface ComposerProps {
  readonly value: string
  readonly onChange: (value: string) => void
  readonly onSend: (value: string) => void
  /** An answer is under way: the button stops it. Writing stays possible. */
  readonly busy?: boolean | undefined
  readonly onStop?: (() => void) | undefined
  readonly placeholder: string
  /** Names the field (default: the placeholder). */
  readonly "aria-label"?: string | undefined
  /** Over the words: files as `Chip`s. */
  readonly attachments?: ReactNode
  /** Under them, on the left: attach, pick a model. */
  readonly tools?: ReactNode
  /** Something without words may be sent (files alone). */
  readonly canSendEmpty?: boolean | undefined
  /** Why nothing can be sent now. */
  readonly disabledReason?: ReactNode
  readonly ref?: Ref<HTMLTextAreaElement> | undefined
  readonly className?: string | undefined
}

/**
 * Where one writes: it grows with the words up to 40 % of the window, Enter sends, Shift+Enter
 * goes to the next line, and Enter that ends a composition never sends.
 */
export const Composer = ({
  value,
  onChange,
  onSend,
  busy = false,
  onStop,
  placeholder,
  attachments,
  tools,
  canSendEmpty = false,
  disabledReason,
  ref,
  className,
  ...aria
}: ComposerProps) => {
  const t = useT(ComponentsMessages)
  const own = useRef<HTMLTextAreaElement | null>(null)
  const setRefs = useMergedRefs(own, ref)
  const blocked = disabledReason !== undefined && disabledReason !== null && disabledReason !== ""
  const sendable = !busy && !blocked && (canSendEmpty || value.trim() !== "")
  const send = (event?: FormEvent) => {
    event?.preventDefault()
    if (sendable) onSend(value)
  }
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== "Enter" || event.shiftKey || isComposing(event)) return
    event.preventDefault()
    send()
  }
  return (
    <form
      onSubmit={send}
      className={cx(
        "flex flex-col gap-1 rounded-2xl border border-field-line bg-field p-2 shadow-sm",
        "transition-[border-color,box-shadow] duration-base focus-within:border-focus focus-within:ring-4 focus-within:ring-focus/15 hover:border-strong focus-within:hover:border-focus",
        className,
      )}
    >
      {!present(attachments) ? null : (
        <div className="flex flex-wrap gap-1.5 px-1.5 pt-1">{attachments}</div>
      )}
      <textarea
        ref={setRefs}
        rows={1}
        value={value}
        placeholder={placeholder}
        aria-label={aria["aria-label"] ?? placeholder}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={onKeyDown}
        className="field-sizing-content max-h-[40vh] min-h-9 w-full resize-none bg-transparent px-2 py-2 text-body-prose text-primary outline-hidden placeholder:text-tertiary"
      />
      <div className="flex items-center gap-1">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1">{tools}</div>
        {busy && onStop !== undefined ? (
          // Two keys, two buttons: one node that turned into "send" under a click would submit.
          <IconButton
            key="stop"
            icon={Square}
            label={t("stop")}
            variant="secondary"
            className="rounded-full! [&_svg]:size-3! [&_svg]:fill-current"
            onClick={onStop}
          />
        ) : (
          <IconButton
            key="send"
            type="submit"
            icon={ArrowUp}
            label={t("send")}
            variant="primary"
            className="rounded-full!"
            disabled={!sendable && !blocked}
            disabledReason={disabledReason}
          />
        )}
      </div>
    </form>
  )
}
