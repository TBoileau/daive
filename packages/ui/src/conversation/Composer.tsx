import { ArrowUp, ChevronRight, Square } from "lucide-react"
import {
  type ClipboardEvent,
  type DragEvent,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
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
import { type ComposerReference, mentionTyped, withMention } from "./mentions.ts"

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
  /** What goes with the word given to `onReference`; `null` while it is searched. */
  readonly references?: ReadonlyArray<ComposerReference> | null | undefined
  /** What is typed after `@`, to offer what goes with it; `null` once it is no longer typed. */
  readonly onReference?: ((typed: string | null) => void) | undefined
  /** Files pasted or dropped on it. */
  readonly onFiles?: ((files: ReadonlyArray<File>) => void) | undefined
  readonly ref?: Ref<HTMLTextAreaElement> | undefined
  readonly className?: string | undefined
}

/** A line of the list: what it writes once picked. */
interface Offer {
  readonly key: string
  /** Already typed in full. */
  readonly whole: boolean
  readonly write: () => { readonly value: string; readonly caret: number }
  readonly row: ReactNode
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
  references,
  onReference,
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
  // `null` until one is in the field: a draft that opens with the page completes nothing.
  const [caret, setCaret] = useState<number | null>(null)
  const [active, setActive] = useState(0)
  /** The text when the list was left: it stays closed until that changes. */
  const [left, setLeft] = useState<string | null>(null)
  const place = useRef<number | null>(null)
  const command = caret === null ? null : commandTyped(value, caret)
  const mention = caret === null || onReference === undefined ? null : mentionTyped(value, caret)
  const typed = mention?.typed ?? null
  const ask = useEffectEvent((word: string | null) => onReference?.(word))
  // In a block: an `async` one gives a promise, which React would take for a cleanup.
  useEffect(() => {
    ask(typed)
  }, [typed])

  const offered: ReadonlyArray<Offer> =
    value === left
      ? []
      : mention !== null
        ? (references ?? []).map((reference) => ({
            key: reference.text,
            whole: !mention.quoted && !reference.more && reference.text === mention.typed,
            write: () => withMention(value, mention, reference),
            row: <ReferenceRow reference={reference} />,
          }))
        : command !== null
          ? commandsFor(commands, command).map((one) => ({
              key: one.name,
              whole: one.name === command,
              write: () => {
                const next = withCommand(value, one.name)
                return { value: next, caret: next.length }
              },
              row: <CommandRow command={one} />,
            }))
          : []
  const at = Math.min(active, offered.length - 1)
  const open = offered.length > 0 || (mention !== null && value !== left)
  const listName = t(mention === null ? "commands" : "references")

  // The browser puts the caret at the end of a text it did not write.
  useLayoutEffect(() => {
    if (place.current === null) return
    own.current?.setSelectionRange(place.current, place.current)
    place.current = null
  }, [value])

  const choose = (offer: Offer | undefined) => {
    if (offer === undefined) return
    const next = offer.write()
    // The same text is not drawn again: nothing would put the caret there.
    if (next.value === value) own.current?.setSelectionRange(next.caret, next.caret)
    else place.current = next.caret
    onChange(next.value)
    setCaret(next.caret)
    setActive(0)
  }
  /** The list takes the key first: `true` when it did. */
  const completes = (event: KeyboardEvent<HTMLTextAreaElement>): boolean => {
    if (!open || isComposing(event)) return false
    if (event.key === "Escape") setLeft(value)
    else if (offered.length === 0) return false
    else if (event.key === "ArrowDown") setActive((at + 1) % offered.length)
    else if (event.key === "ArrowUp") setActive((at - 1 + offered.length) % offered.length)
    else if (event.key === "Tab" || (event.key === "Enter" && !event.shiftKey)) {
      // Written whole, Enter sends it as any message.
      if (event.key === "Enter" && offered[at]?.whole) return false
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
          setActive(0)
          setLeft(null)
          onChange(event.target.value)
        }}
        onSelect={(event) => setCaret(event.currentTarget.selectionStart)}
        onPaste={(event) => {
          const { types, files } = event.clipboardData
          // A spreadsheet puts a picture of the cells beside their text. A copied file has a text
          // too, its name, but no HTML.
          if (types.includes("text/plain") && types.includes("text/html")) return
          takeFiles(event, files)
        }}
        onKeyDown={onKeyDown}
        className="field-sizing-content max-h-[40vh] min-h-9 w-full resize-none bg-transparent px-2 py-2 text-body-prose text-primary outline-hidden placeholder:text-tertiary"
      />
      <CaretPopover
        open={open}
        onClose={() => setLeft(value)}
        field={own}
        position={mention?.start ?? 0}
        className="w-96 max-w-[calc(100vw-16px)]"
        aria-label={listName}
      >
        {offered.length === 0 ? (
          <p role="status" className="px-3.5 py-2.5 text-small text-secondary">
            {t(references === null ? "searching" : "referencesNone")}
          </p>
        ) : (
          <div id={listId} role="listbox" aria-label={listName} className="overflow-y-auto p-1">
            {offered.map((offer, index) => (
              // biome-ignore lint/a11y/useKeyWithClickEvents: the keyboard goes through the field.
              <div
                key={offer.key}
                id={`${listId}-${index}`}
                ref={(node) => {
                  if (index === at) node?.scrollIntoView({ block: "nearest" })
                }}
                role="option"
                tabIndex={-1}
                aria-selected={index === at}
                // The field keeps the focus.
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(offer)}
                className={cx(
                  "cursor-pointer rounded-md px-2.5 py-1.5",
                  index === at ? "bg-selected" : "hover:bg-hover",
                )}
              >
                {offer.row}
              </div>
            ))}
          </div>
        )}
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

const CommandRow = ({ command }: { readonly command: ComposerCommand }) => (
  <span className="flex min-w-0 flex-col">
    <span className="truncate font-mono text-mono text-primary">
      /{command.name}
      {command.hint === undefined ? null : <span className="text-tertiary"> {command.hint}</span>}
    </span>
    {command.description === undefined ? null : (
      <span className="truncate text-small text-secondary">{command.description}</span>
    )}
  </span>
)

const ReferenceRow = ({ reference }: { readonly reference: ComposerReference }) => {
  const Icon = reference.icon
  return (
    <span className="flex min-w-0 items-center gap-2">
      {Icon === undefined ? null : <Icon aria-hidden className="size-4 shrink-0 text-secondary" />}
      <span className="min-w-0 truncate text-body text-primary">{reference.label}</span>
      {present(reference.description) ? (
        <span className="min-w-0 flex-1 truncate text-small text-tertiary">
          {reference.description}
        </span>
      ) : null}
      {reference.more ? (
        <ChevronRight aria-hidden className="ml-auto size-3.5 shrink-0 text-tertiary" />
      ) : null}
    </span>
  )
}
