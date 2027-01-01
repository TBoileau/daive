import { ArrowUp, Square } from "lucide-react"
import {
  type ClipboardEvent,
  type DragEvent,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
  useId,
  useRef,
  useState,
} from "react"
import { cx } from "../internal/cx.ts"
import { useT } from "../internal/i18n.tsx"
import { isComposing } from "../internal/isComposing.ts"
import { present } from "../internal/present.ts"
import { useMergedRefs } from "../internal/useMergedRefs.ts"
import { ComponentsMessages } from "../messages.ts"
import { CaretPopover } from "../overlay/CaretPopover.tsx"
import { IconButton } from "../primitives/IconButton.tsx"
import { type ComposerCommand, commandsFor, commandTyped, withCommand } from "./commands.ts"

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
  /** What a message may start with, offered after `/`. */
  readonly commands?: ReadonlyArray<ComposerCommand> | undefined
  /** Files pasted or dropped on it. */
  readonly onFiles?: ((files: ReadonlyArray<File>) => void) | undefined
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
  commands = [],
  onFiles,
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
  const listId = useId()
  const [caret, setCaret] = useState(value.length)
  const [active, setActive] = useState(0)
  /** What was typed when the list was left: it stays closed until that changes. */
  const [left, setLeft] = useState<string | null>(null)
  const typed = commandTyped(value, caret)
  const offered = typed === null || typed === left ? [] : commandsFor(commands, typed)
  const at = Math.min(active, offered.length - 1)
  const choose = (command: ComposerCommand | undefined) => {
    if (command === undefined) return
    const next = withCommand(value, command.name)
    onChange(next)
    setCaret(next.length)
    setActive(0)
  }
  /** The list takes the key first: `true` when it did. */
  const completes = (event: KeyboardEvent<HTMLTextAreaElement>): boolean => {
    if (offered.length === 0 || isComposing(event)) return false
    if (event.key === "ArrowDown") setActive((at + 1) % offered.length)
    else if (event.key === "ArrowUp") setActive((at - 1 + offered.length) % offered.length)
    else if (event.key === "Escape") setLeft(typed)
    else if (event.key === "Tab" || (event.key === "Enter" && !event.shiftKey)) {
      // Written whole, Enter sends it as any message.
      if (event.key === "Enter" && offered[at]?.name === typed) return false
      choose(offered[at])
    } else return false
    event.preventDefault()
    event.stopPropagation()
    return true
  }
  const takeFiles = (event: ClipboardEvent | DragEvent, files: FileList | undefined) => {
    if (onFiles === undefined || files === undefined || files.length === 0) return
    event.preventDefault()
    onFiles([...files])
  }
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (completes(event)) return
    if (event.key !== "Enter" || event.shiftKey || isComposing(event)) return
    event.preventDefault()
    send()
  }
  return (
    <form
      onSubmit={send}
      onDragOver={(event) => {
        if (onFiles !== undefined) event.preventDefault()
      }}
      onDrop={(event) => takeFiles(event, event.dataTransfer.files)}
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
        {...(offered.length === 0
          ? {}
          : {
              "aria-autocomplete": "list",
              "aria-controls": listId,
              "aria-activedescendant": `${listId}-${at}`,
            })}
        onChange={(event) => {
          setCaret(event.target.selectionStart)
          setLeft(null)
          setActive(0)
          onChange(event.target.value)
        }}
        onSelect={(event) => setCaret(event.currentTarget.selectionStart)}
        onPaste={(event) => takeFiles(event, event.clipboardData.files)}
        onKeyDown={onKeyDown}
        className="field-sizing-content max-h-[40vh] min-h-9 w-full resize-none bg-transparent px-2 py-2 text-body-prose text-primary outline-hidden placeholder:text-tertiary"
      />
      <CaretPopover
        open={offered.length > 0}
        onClose={() => setLeft(typed)}
        field={own}
        position={0}
        className="w-96 max-w-[calc(100vw-16px)]"
        aria-label={t("commands")}
      >
        <div id={listId} role="listbox" aria-label={t("commands")} className="overflow-y-auto p-1">
          {offered.map((command, index) => (
            // biome-ignore lint/a11y/useKeyWithClickEvents: the keyboard goes through the field.
            <div
              key={command.name}
              id={`${listId}-${index}`}
              ref={(node) => {
                if (index === at) node?.scrollIntoView({ block: "nearest" })
              }}
              role="option"
              tabIndex={-1}
              aria-selected={index === at}
              onClick={() => choose(command)}
              className={cx(
                "flex cursor-pointer flex-col rounded-md px-2.5 py-1.5",
                index === at ? "bg-selected" : "hover:bg-hover",
              )}
            >
              <span className="truncate font-mono text-mono text-primary">
                /{command.name}
                {command.hint === undefined ? null : (
                  <span className="text-tertiary"> {command.hint}</span>
                )}
              </span>
              {command.description === undefined ? null : (
                <span className="truncate text-small text-secondary">{command.description}</span>
              )}
            </div>
          ))}
        </div>
      </CaretPopover>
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
