import { useLoadable } from "@daive/sdk/web"
import { type Reference, RUNS, referencesIn, WORK, writtenAs } from "@daive/sdk/work"
import { actionIconOf, type ComposerReference } from "@daive/ui"
import { useText } from "@daive/ui/i18n/react"
import { AsyncResult, Atom } from "effect/reactivity"
import { File, Folder } from "lucide-react"
import { useState } from "react"
import { sessions, type ThreadEntry } from "../../shared/sessions.ts"
import { client as work } from "../work/client.ts"
import { client } from "./client.ts"

/** What moves while it is shown. */
const LIVE = { reactivityKeys: [WORK, RUNS, sessions.id] }

const none = Atom.make(AsyncResult.success([]))
const resolved = Atom.family((written: string) =>
  work.query(
    "ResolveReferences",
    { references: referencesIn(written).map(({ prefix, id }) => ({ prefix, id })) },
    LIVE,
  ),
)
/** What is pointed at, once it is known: atoms are told apart by a text. */
export const citedAtom = (written: string): ReturnType<typeof resolved> =>
  written === "" ? none : resolved(written)

/** Kept with each: one is being written, and the others do not change. */
const pointed = new WeakMap<ThreadEntry, ReadonlyArray<string>>()
const pointedIn = (entry: ThreadEntry): ReadonlyArray<string> => {
  const before = pointed.get(entry)
  if (before !== undefined) return before
  // What is being written may still change what it points at.
  const isSaid = entry.kind === "me" || entry.kind === "told" || entry.kind === "claude"
  const written =
    !isSaid || (entry.kind === "claude" && entry.writing)
      ? []
      : referencesIn(entry.text).map(writtenAs)
  const all =
    entry.kind === "told"
      ? [...written, writtenAs({ prefix: entry.from.type, id: entry.from.id })]
      : written
  pointed.set(entry, all)
  return all
}
/** All that a conversation points at, each once: they are asked for together. */
export const citedIn = (entries: ReadonlyArray<ThreadEntry>): string =>
  asOne(entries.flatMap(pointedIn))

/** The same for words that are not of a conversation. */
export const citedInAll = (texts: ReadonlyArray<string>): string =>
  asOne(texts.flatMap((text) => referencesIn(text).map(writtenAs)))

const asOne = (written: ReadonlyArray<string>) => [...new Set(written)].toSorted().join(" ")

const kindsAtom = work.query("ListReferenceKinds", undefined)
const searchAtom = Atom.family((asked: string) => {
  const cut = asked.indexOf("/")
  return work.query("SearchReferences", {
    prefix: asked.slice(0, cut),
    typed: asked.slice(cut + 1),
  })
})
const pathsAtom = Atom.family((asked: string) => {
  const cut = asked.indexOf("/")
  return client.query(
    "ListPaths",
    { id: asked.slice(0, cut), typed: asked.slice(cut + 1) },
    { reactivityKeys: [] },
  )
})

/** What is typed after `@` is a kind, and a folder that has its name is another path to it. */
export const pathOffered = (path: string, prefixes: ReadonlyArray<string>) =>
  prefixes.some((prefix) => path.startsWith(`${prefix}/`)) ? `./${path}` : path

/** What the field of a session offers after `@`: the kinds first, then files and folders. */
export const useComposerReferences = (id: string) => {
  const text = useText()
  const [typed, setTyped] = useState<string | null>(null)
  const kinds = useLoadable(typed === null ? none : kindsAtom).value
  const kind = kinds?.find(({ prefix }) => typed?.startsWith(`${prefix}/`))
  const found = useLoadable(typed === null || kind === undefined ? none : searchAtom(typed))
  const paths = useLoadable(
    typed === null || kinds === undefined || kind !== undefined
      ? none
      : pathsAtom(`${id}/${typed}`),
  )
  const shown = (one: Reference): ComposerReference => ({
    text: writtenAs(one).slice(1),
    label: one.title,
    description: [one.title === one.id ? null : one.id, one.detail && text(one.detail)]
      .filter(Boolean)
      .join(" · "),
    icon: actionIconOf(one.icon ?? kind?.icon),
  })
  const offered = (): ReadonlyArray<ComposerReference> | null => {
    if (typed === null) return []
    if (kind !== undefined) {
      // A kind that cannot be read offers nothing: what is typed is sent all the same.
      return found.state._tag === "Failed" ? [] : (found.value?.map(shown) ?? null)
    }
    if (kinds === undefined || (paths.value === undefined && paths.state._tag !== "Failed")) {
      return null
    }
    const start = typed.toLowerCase()
    const prefixes = kinds.map(({ prefix }) => prefix)
    return [
      ...kinds
        .filter(
          ({ prefix, name }) =>
            prefix.startsWith(start) || text(name).toLowerCase().startsWith(start),
        )
        .map(({ prefix, name, icon }) => ({
          ...{ text: `${prefix}/`, label: text(name), description: `@${prefix}/`, more: true },
          icon: actionIconOf(icon),
        })),
      ...(paths.value ?? []).map(({ path, folder }) => ({
        text: pathOffered(path, prefixes),
        label: path,
        ...(folder ? { icon: Folder, more: true } : { icon: File }),
      })),
    ]
  }
  return { references: offered(), onReference: setTyped }
}
