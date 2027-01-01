import { Effect } from "effect"
import type { Failure } from "../plugin/index.ts"
import {
  conditionsOf,
  type Store,
  type StoreFilter,
  type Subject,
  type SubjectKindInfo,
  subjectIdOf,
} from "../work/index.ts"
import { Contracts, defineContract } from "./Contracts.ts"

/** What a space can be about: what there is, and what belongs to one. */
export interface SubjectKind extends SubjectKindInfo {
  readonly all: Effect.Effect<ReadonlyArray<Omit<Subject, "kind">>, Failure>
  /** The items that are of one, whether it is still among them or not; none for what is no id of this kind. */
  readonly holds: (id: string) => ReadonlyArray<StoreFilter>
}

/** The kinds of the plugins that run. */
export const subjectContract = defineContract<SubjectKind>()("work.subject")

/**
 * Lets a space be about what the items of a store share, for as long as the plugin runs: the
 * milestone they are in, the repository they are of.
 */
export const serveSubjects = <Item>(
  store: Pick<Store<Item>, "id" | "fields">,
  given: SubjectKindInfo & {
    readonly items: Effect.Effect<ReadonlyArray<Item>>
    /**
     * The fields of the store that tell one from the others, its name last: a milestone is told by
     * `["project", "milestone"]`. An item is of the first of these it holds whole.
     */
    readonly by: ReadonlyArray<ReadonlyArray<string>>
    /** Its service says that it is closed. */
    readonly isClosed?: (item: Item) => boolean
    /** Nothing is left to do on the item; without it, only its service says that one is over. */
    readonly isOver?: (item: Item) => boolean
  },
) => {
  const { id: kind, name, icon, items, isClosed, isOver } = given
  const by = given.by.map((names) =>
    names.map((name) => {
      const field = store.fields.find((one) => one.name === name)
      // What belongs to one is found by these: under another name, nothing ever would be.
      if (field === undefined) throw new Error(`${store.id} has no field "${name}".`)
      return field
    }),
  )
  const valuesOf = (item: Item) => {
    for (const fields of by) {
      const held = fields.flatMap(({ name, read }) => {
        const value = read(item)
        return typeof value === "string" && value !== "" ? [[name, value] as const] : []
      })
      if (held.length === fields.length) return held
    }
    return []
  }
  /** A filter that says nothing is true of everything: an id that is not one of these holds nothing. */
  const isWhole = (conditions: ReturnType<typeof conditionsOf>) =>
    conditions.every(({ values }) => values.every((value) => value !== "")) &&
    by.some(
      (fields) =>
        fields.length === conditions.length &&
        fields.every(({ name }) => conditions.some(({ field }) => field === name)),
    )
  return Contracts.use((contracts) =>
    contracts.provide(subjectContract, {
      ...{ id: kind, name, icon },
      holds: (id) => {
        const conditions = conditionsOf(id)
        return isWhole(conditions) ? [{ store: store.id, conditions }] : []
      },
      all: Effect.map(items, (all) => {
        const found = new Map<string, Omit<Subject, "kind">>()
        const closed = new Set<string>()
        for (const item of all) {
          const values = valuesOf(item)
          const own = values.at(-1)?.[1]
          if (own === undefined) continue
          const id = subjectIdOf(Object.fromEntries(values))
          if (isClosed?.(item) === true) closed.add(id)
          const isLeft = isOver?.(item) !== true
          found.set(id, {
            ...{ id, name: own, detail: values.at(-2)?.[1] ?? null },
            over: closed.has(id) || (!isLeft && found.get(id)?.over !== false),
          })
        }
        return [...found.values()].toSorted((a, b) => a.name.localeCompare(b.name))
      }),
    }),
  )
}
