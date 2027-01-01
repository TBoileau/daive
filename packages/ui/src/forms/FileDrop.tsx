import { File as FileIcon, UploadCloud, X } from "lucide-react"
import { type DragEvent, type ReactNode, useEffect, useRef, useState } from "react"
import { cx, focusRing } from "../internal/cx.ts"
import { useFormatters, useT } from "../internal/i18n.tsx"
import { ComponentsMessages } from "../messages.ts"
import { IconButton } from "../primitives/IconButton.tsx"

export interface FileDropProps {
  readonly files: ReadonlyArray<File>
  readonly onChange: (files: ReadonlyArray<File>) => void
  /** As the `accept` of a file input: `image/*,.pdf`. Dropped files are held to it too. */
  readonly accept?: string | undefined
  readonly multiple?: boolean | undefined
  /** In bytes, per file. */
  readonly maxSize?: number | undefined
  /** What is expected: "PNG or PDF, 5 MB at most". */
  readonly hint?: ReactNode
  readonly disabled?: boolean | undefined
  readonly id?: string | undefined
  readonly "aria-label"?: string | undefined
  readonly "aria-describedby"?: string | undefined
  readonly className?: string | undefined
}

/** Whether a file is of a kind `accept` names, as the browser's own picker reads it. */
export const acceptsFile = (
  file: { readonly name: string; readonly type: string },
  accept: string | undefined,
): boolean => {
  const kinds = (accept ?? "")
    .split(",")
    .map((kind) => kind.trim().toLowerCase())
    .filter((kind) => kind !== "")
  if (kinds.length === 0) return true
  const name = file.name.toLowerCase()
  const type = file.type.toLowerCase()
  return kinds.some((kind) =>
    kind.startsWith(".")
      ? name.endsWith(kind)
      : kind.endsWith("/*")
        ? type.startsWith(kind.slice(0, -1))
        : type === kind,
  )
}

/** A file has no id: one is given to each the first time it is listed. */
const KEYS = new WeakMap<File, number>()
let lastKey = 0
const keyOf = (file: File): number => {
  const known = KEYS.get(file)
  if (known !== undefined) return known
  lastKey += 1
  KEYS.set(file, lastKey)
  return lastKey
}

/**
 * Files dropped on it or chosen in the system's picker, with what was added under it. A file too
 * large or of another kind is left out, and a line says which one and why.
 */
export const FileDrop = ({
  files,
  onChange,
  accept,
  multiple = false,
  maxSize,
  hint,
  disabled = false,
  id,
  className,
  ...aria
}: FileDropProps) => {
  const t = useT(ComponentsMessages)
  const f = useFormatters()
  const input = useRef<HTMLInputElement | null>(null)
  // Entering a child fires a leave on its parent: only the last one leaves for good.
  const depth = useRef(0)
  const list = useRef<HTMLUListElement | null>(null)
  const zone = useRef<HTMLButtonElement | null>(null)
  const removed = useRef<number | null>(null)
  // The removed row had the focus: the next one takes it, or the drop zone.
  useEffect(() => {
    const place = removed.current
    if (place === null) return
    removed.current = null
    const rows = list.current?.querySelectorAll<HTMLElement>("button") ?? []
    const next = rows[Math.min(place, rows.length - 1)] ?? zone.current
    next?.focus()
  }, [files])
  const [over, setOver] = useState(false)
  const [refused, setRefused] = useState<ReadonlyArray<string>>([])

  const add = (given: ReadonlyArray<File>) => {
    const why: string[] = []
    const good = given.filter((file) => {
      if (!acceptsFile(file, accept)) why.push(t("fileRefused", { name: file.name }))
      else if (maxSize !== undefined && file.size > maxSize) {
        why.push(t("fileTooLarge", { name: file.name, max: f.bytes(maxSize) }))
      } else return true
      return false
    })
    if (!multiple && good.length > 1) why.push(t("fileOneOnly"))
    setRefused(why)
    if (good.length > 0) onChange(multiple ? [...files, ...good] : good.slice(0, 1))
  }
  const leave = () => {
    depth.current = 0
    setOver(false)
  }
  const onDrop = (event: DragEvent) => {
    event.preventDefault()
    leave()
    if (!disabled) add([...event.dataTransfer.files])
  }
  return (
    <div className={cx("flex flex-col gap-2", className)}>
      <button
        ref={zone}
        type="button"
        id={id}
        disabled={disabled}
        aria-describedby={aria["aria-describedby"]}
        onClick={() => input.current?.click()}
        onDragEnter={(event) => {
          event.preventDefault()
          depth.current += 1
          if (!disabled) setOver(true)
        }}
        onDragOver={(event) => event.preventDefault()}
        onDragLeave={() => {
          depth.current -= 1
          if (depth.current <= 0) leave()
        }}
        onDrop={onDrop}
        data-over={over ? "" : undefined}
        className={cx(
          "group/drop flex flex-col items-center gap-1.5 rounded-xl border border-dashed border-strong bg-field px-6 py-8 text-center",
          "transition-[border-color,background-color,scale] duration-base ease-out",
          "not-disabled:hover:border-accent not-disabled:hover:bg-selected",
          "data-over:scale-[1.01] data-over:border-solid data-over:border-accent data-over:bg-selected",
          "disabled:cursor-not-allowed disabled:opacity-50",
          focusRing,
        )}
      >
        {aria["aria-label"] === undefined ? null : (
          <span className="sr-only">{aria["aria-label"]}</span>
        )}
        <span className="mb-1 flex size-10 items-center justify-center rounded-xl bg-working-soft text-accent ring-1 ring-working-line transition-transform duration-deliberate ease-spring ring-inset group-hover/drop:-translate-y-0.5 group-data-over/drop:-translate-y-1 group-data-over/drop:scale-110">
          <UploadCloud aria-hidden className="size-5" />
        </span>
        <span className="text-body font-medium text-primary">
          {over ? t("dropNow") : t("dropFiles")}
        </span>
        {hint === undefined ? null : <span className="text-small text-secondary">{hint}</span>}
      </button>
      <input
        ref={input}
        type="file"
        hidden
        accept={accept}
        multiple={multiple}
        onChange={(event) => {
          add([...(event.target.files ?? [])])
          // The same file chosen again must fire again.
          event.target.value = ""
        }}
      />
      <div role="status" className="text-small text-danger empty:hidden">
        {refused.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
      {files.length === 0 ? null : (
        <ul
          ref={list}
          className="flex flex-col divide-y divide-subtle rounded-xl border border-default bg-raised"
        >
          {files.map((file, index) => (
            <li key={keyOf(file)} className="flex animate-rise items-center gap-3 px-3 py-2">
              <FileIcon aria-hidden className="size-4 shrink-0 text-tertiary" />
              <span className="min-w-0 flex-1 truncate text-body">{file.name}</span>
              <span className="text-small text-tertiary tabular-nums">{f.bytes(file.size)}</span>
              <IconButton
                icon={X}
                size="sm"
                label={t("removeValue", { value: file.name })}
                disabled={disabled}
                onClick={() => {
                  removed.current = index
                  onChange(files.filter((_, place) => place !== index))
                }}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
