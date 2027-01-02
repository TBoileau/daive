import type { Contracts } from "@daive/sdk/server"
import { subjectContract } from "@daive/sdk/server"
import type { ItemRef, StoreFilter, StoreItem, SubjectRef } from "@daive/sdk/work"
import { Effect } from "effect"
import type { Space, SpaceItem } from "../../shared/spaces.ts"
import type { Stores } from "../work/makeStores.ts"

export const keyOf = ({ store, id }: ItemRef) => `${store} ${id}`

type Found = SpaceItem & Pick<StoreItem, "url" | "links">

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
  /** One store that cannot be read takes nothing from the others. */
  const read = (...asked: Parameters<Stores["items"]>) =>
    Effect.orElseSucceed(
      Effect.map(stores.items(...asked), ({ items }) => items),
      () => [],
    )
  const found = (store: string, by: SpaceItem["by"]) => (item: StoreItem) => ({
    ...{ store, id: item.id, title: item.title, href: item.href, by },
    over: item.over ?? null,
    ...(item.url === undefined ? {} : { url: item.url }),
    ...(item.links === undefined ? {} : { links: item.links }),
  })

  return {
    heldBy,
    of: Effect.fn("spaces.members")(function* ({
      subjects,
      views,
    }: Pick<Space, "subjects" | "views">) {
      const members = new Map<string, Found>()
      const add = (all: ReadonlyArray<Found>) => {
        for (const one of all) {
          // What it is there by comes first: a subject, then a view, then a link.
          if (!members.has(keyOf(one))) members.set(keyOf(one), one)
        }
      }
      for (const { store, conditions } of yield* heldBy(subjects)) {
        add((yield* read(store, conditions, Number.POSITIVE_INFINITY)).map(found(store, "subject")))
      }
      for (const { store, view } of views) {
        add((yield* read(store, [], Number.POSITIVE_INFINITY, view)).map(found(store, "view")))
      }
      const held = [...members.values()]
      const urls = new Set(held.flatMap(({ url }) => url ?? []))
      const links = new Set(held.flatMap(({ links }) => links ?? []))
      if (urls.size > 0 || links.size > 0) {
        for (const { id: store } of yield* stores.all) {
          const all = yield* read(store, [], Number.POSITIVE_INFINITY)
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
export type Members = ReturnType<typeof makeMembers>
