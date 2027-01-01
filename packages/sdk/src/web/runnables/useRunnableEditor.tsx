import { schemaIsWhole } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { type ReactNode, useRef, useState } from "react"
import { type RunnableFile, type RunnableHead, TOOL_NAME } from "../../work/index.ts"
import { navigate } from "../navigation.ts"
import { useDraft } from "../useDraft.ts"
import { RunnableMessages } from "./messages.ts"
import { useStart } from "./useStart.tsx"

/** What its page changes: its head, what it runs, and what its kind adds. */
export type Written = RunnableHead & { readonly source: string }

export interface RunnableEditorOptions<A extends Written> {
  readonly kind: string
  readonly listHref: string
  readonly hrefOf: (id: string) => string
  /** `null` for a new one. */
  readonly saved: (A & Pick<RunnableFile, "id" | "file" | "version" | "neverAlone">) | null
  /** What a new one starts with: it has every field. */
  readonly initial: A
  /** Gives its id, or `null` when it was refused. */
  readonly save: {
    readonly pending: boolean
    readonly run: (id: string | null, was: string | null, value: A) => Promise<string | null>
  }
  readonly remove: (id: string) => Promise<boolean>
  /** Why it cannot be saved yet. */
  readonly missing?: (value: A) => string | undefined
}

export type Side = "inputs" | "outputs"

/** What a page that writes something that runs holds: what is typed, and what becomes of it. */
export interface RunnableEditor<A extends Written> {
  readonly kind: string
  readonly saved: RunnableEditorOptions<A>["saved"]
  readonly value: A
  readonly change: (next: Partial<A>) => void
  readonly dirty: boolean
  readonly pending: boolean
  readonly disabledReason: string | undefined
  /** Why it could not be saved, were it changed so. */
  readonly reasonWith: (next: Partial<A>) => string | undefined
  /** A JSON Schema that does not read yet. */
  readonly unread: ReadonlyArray<Side>
  readonly setUnread: (side: Side, is: boolean) => void
  /** Saves what changed, and `also`. Whether what is saved is then what is shown. */
  readonly save: (also?: Partial<A>) => Promise<boolean>
  readonly discard: () => void
  /** As `useDraft` has it. */
  readonly discards: number
  readonly remove: () => Promise<void>
  /** The names of what it must be started from, or `null`. */
  readonly items: string | null
  readonly start: () => void
  readonly startDisabledReason: string | undefined
  /** What asks for its inputs: to be drawn once in the page. */
  readonly launcher: ReactNode
}

export const useRunnableEditor = <A extends Written>({
  kind,
  listHref,
  hrefOf,
  saved,
  initial,
  save,
  remove,
  missing,
}: RunnableEditorOptions<A>): RunnableEditor<A> => {
  const t = useT(RunnableMessages)
  const draft = useDraft<A, string | null>(
    saved === null ? initial : pick(saved, initial),
    saved?.version ?? null,
  )
  const [unread, setUnread] = useState<ReadonlyArray<Side>>([])
  const { from, start, launcher } = useStart(kind)
  const { value } = draft
  // Two changes before the page is drawn again, as code and what it may do, keep both.
  const latest = useRef(value)
  latest.current = value
  const items = from(value)
  const savedItems = saved === null ? null : from(saved)
  const reasonOf = (written: A) =>
    written.name.trim() === ""
      ? t("needsName")
      : unread.length > 0 || !schemaIsWhole(written.inputs) || !schemaIsWhole(written.outputs)
        ? t("needsFields")
        : written.tool !== null && !TOOL_NAME.test(written.tool.name)
          ? t("needsTool")
          : missing?.(written)
  return {
    ...{ kind, saved, value, items, launcher, unread },
    change: (next) => {
      latest.current = { ...latest.current, ...next }
      draft.change(latest.current)
    },
    dirty: draft.dirty || unread.length > 0,
    pending: save.pending,
    disabledReason: reasonOf(value),
    reasonWith: (next) => reasonOf({ ...value, ...next }),
    setUnread: (side, is) =>
      setUnread((now) => [...now.filter((one) => one !== side), ...(is ? [side] : [])]),
    save: async (also = {}) => {
      const typed = latest.current
      const written = { ...typed, ...also }
      if (reasonOf(written) !== undefined || save.pending) return false
      if (saved !== null && !draft.dirty) return true
      const id = await save.run(saved?.id ?? null, draft.on, written)
      if (id === null) return false
      if (saved === null) navigate(hrefOf(id))
      else draft.settle(typed)
      return true
    },
    discard: draft.discard,
    discards: draft.discards,
    remove: async () => {
      if (saved !== null && (await remove(saved.id))) navigate(listHref)
    },
    start: () => {
      if (saved !== null) start(saved)
    },
    startDisabledReason:
      savedItems !== null
        ? t("startedFrom", { items: savedItems })
        : draft.dirty
          ? t("saveFirst")
          : undefined,
  }
}

/** Of `from`, what `shape` has: the rest is read, not written. */
const pick = <A extends object>(from: A, shape: A) =>
  Object.fromEntries(Object.keys(shape).map((key) => [key, from[key as keyof A]])) as A
