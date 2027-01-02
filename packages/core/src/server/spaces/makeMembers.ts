import type { Contracts } from "@daive/sdk/server"
import { subjectContract } from "@daive/sdk/server"
import {
  type ItemRef,
  readSpaceView,
  type StoreFilter,
  type StoreItem,
  type SubjectRef,
} from "@daive/sdk/work"
import { Effect } from "effect"
import type { Space, SpaceItem } from "../../shared/spaces.ts"
import type { Stores } from "../work/makeStores.ts"

export const keyOf = ({ store, id }: ItemRef) => `${store} ${id}`

type Found = SpaceItem & Pick<StoreItem, "url" | "links">

/**
 * Reads each part of a store once, for spaces that are looked at together. One that cannot be
 * read takes nothing from the others.
 */
const readerOf = (stores: Stores) => () => {
  const known = new Map<string, ReadonlyArray<StoreItem>>()
  return Effect.fnUntraced(function* (
    store: string,
    { conditions = [], view }: Partial<Pick<StoreFilter, "conditions">> & { view?: string } = {},
  ) {
    const key = JSON.stringify([store, view, conditions])
    const before = known.get(key)
    if (before !== undefined) return before
    const items = yield* Effect.orElseSucceed(
      Effect.map(
        stores.items(store, conditions, Number.POSITIVE_INFINITY, view),
        ({ items }) => items,
      ),
      (): ReadonlyArray<StoreItem> => [],
    )
    known.set(key, items)
    return items
  })
}
type Reader = ReturnType<ReturnType<typeof readerOf>>

/** Which items are in a space: those of its subjects and of its views, and what they are tied to. */
export const makeMembers = ({
  contracts,
  stores,
}: {
  readonly contracts: Contracts["Service"]
  readonly stores: Stores
}) => {
  const heldBy = Effect.fnUntraced(function* (subjects: ReadonlyArray<SubjectRef>) {
    const kinds = yield* contracts.sources(subjectContract)
    return subjects.flatMap(
      ({ kind, id }): ReadonlyArray<StoreFilter> =>
        kinds.find((one) => one.id === kind)?.holds(id) ?? [],
    )
  })
  const reader = readerOf(stores)
  const found = (store: string, by: SpaceItem["by"]) => (item: StoreItem) => ({
    ...{ store, id: item.id, title: item.title, href: item.href, by },
    over: item.over ?? null,
    ...(item.url === undefined ? {} : { url: item.url }),
    ...(item.links === undefined ? {} : { links: item.links }),
  })

  return {
    heldBy,
    reader,
    of: Effect.fn("spaces.members")(function* (
      { subjects, views }: Pick<Space, "subjects" | "views">,
      read: Reader = reader(),
    ) {
      const members = new Map<string, Found>()
      const add = (all: ReadonlyArray<Found>) => {
        for (const one of all) {
          // What it is there by comes first: a subject, then a view, then a link.
          if (!members.has(keyOf(one))) members.set(keyOf(one), one)
        }
      }
      for (const { store, conditions } of yield* heldBy(subjects)) {
        add((yield* read(store, { conditions })).map(found(store, "subject")))
      }
      for (const { store, view } of views) {
        // What a space holds is never told by what a space holds: it would have no end.
        if (readSpaceView(view) !== null) continue
        add((yield* read(store, { view })).map(found(store, "view")))
      }
      const held = [...members.values()]
      const urls = new Set(held.flatMap(({ url }) => url ?? []))
      const links = new Set(held.flatMap(({ links }) => links ?? []))
      if (urls.size > 0 || links.size > 0) {
        for (const { id: store } of yield* stores.all) {
          const all = yield* read(store)
          add(
            all
              .filter(
                (item) =>
                  (item.url !== undefined && links.has(item.url)) ||
                  item.links?.some((link) => urls.has(link)) === true,
              )
              .map(found(store, "linked")),
          )
        }
      }
      return new Map(
        [...members].map(([key, { url: _, links: __, ...item }]) => [
          key,
          item satisfies SpaceItem,
        ]),
      )
    }),
  }
}
