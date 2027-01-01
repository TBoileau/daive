import { useMemo } from "react"
import type { Text } from "../../i18n/index.ts"
import { type Condition, itemsIn, type Store, viewHref, viewsOf } from "../../work/index.ts"
import { useLoadable } from "../query.ts"
import { viewsAtom } from "./client.ts"

export interface InView<Item> {
  readonly name: Text
  readonly href: string
  /** It was removed: nothing is in it, and whoever shows it says why. */
  readonly gone: boolean
  /** While the views are read, or when they could not be: what to show instead. */
  readonly unread: Pick<ReturnType<typeof useLoadable<unknown, unknown>>, "state" | "retry"> | null
  readonly conditions: ReadonlyArray<Condition>
  readonly shown: ReadonlyArray<Item>
}

const ALL: ReadonlyArray<Condition> = []

/** One view of a store, for a template that shows its items its own way; all of them without one. */
export const useInView = <Item>(
  store: Store<Item>,
  items: ReadonlyArray<Item>,
  id: string | null,
): InView<Item> => {
  const { value: saved, state, retry } = useLoadable(viewsAtom)
  const own = useMemo(() => viewsOf(store), [store])
  const view = useMemo(
    () => [...own, ...(saved ?? [])].find((one) => one.id === id),
    [own, saved, id],
  )
  const all = own.find((one) => one.conditions.length === 0)?.id
  const shownAs = id ?? all
  const conditions = id === null ? ALL : view?.conditions
  return {
    name: view?.name ?? store.name,
    href: shownAs === undefined ? store.href : viewHref(store, shownAs),
    gone: conditions === undefined && saved !== undefined,
    unread: conditions === undefined && saved === undefined ? { state, retry } : null,
    conditions: conditions ?? ALL,
    shown: useMemo(
      () => (conditions === undefined ? [] : itemsIn(store, items, conditions, Date.now())),
      [store, items, conditions],
    ),
  }
}
