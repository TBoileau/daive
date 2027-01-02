import type { ViewBarProps } from "@daive/ui"
import { useText } from "@daive/ui/i18n/react"
import { Option, Schema } from "effect"
import { useMemo } from "react"
import {
  type Condition,
  Conditions,
  fieldsOf,
  ITEM_ID,
  itemsIn,
  readSpaceView,
  type Store,
  saidOf,
  type View,
  viewsOf,
} from "../../work/index.ts"
import { stayed, useFilters } from "../navigation.ts"
import { useLoadable, useRun } from "../query.ts"
import { REACTIVITY, removeViewAtom, saveViewAtom, viewsAtom } from "./client.ts"
import { useDrawnFields } from "./useDrawnFields.ts"

const Kept = Schema.fromJsonString(Conditions)
const readKept = Schema.decodeUnknownOption(Kept)
const writeKept = Schema.encodeSync(Kept)
const NONE: ReadonlyArray<View> = []
const UNFILTERED: ReadonlyArray<Condition> = []

const isOfSpace = ({ field }: Condition) => field === ITEM_ID.name

const inAddress = (query: URLSearchParams) => ({
  view: query.get("view") ?? "",
  filters: query.get("filters") ?? "",
})

/** The views of a store on its page: the one shown and its filters are in the address. */
export const useStoreViews = <Item>(
  store: Store<Item>,
  items: ReadonlyArray<Item>,
): { readonly shown: ReadonlyArray<Item>; readonly bar: ViewBarProps } => {
  const text = useText()
  const [address, change] = useFilters(inAddress)
  const { value: saved = NONE } = useLoadable(viewsAtom)
  const save = useRun(saveViewAtom)
  const remove = useRun(removeViewAtom)
  const views = useMemo(
    () => [
      ...viewsOf(store),
      ...saved.filter(
        (view) =>
          view.store === store.id &&
          // That of a space shows once something in it leads here.
          (!view.builtIn || (readSpaceView(view.id) !== null && view.id === address.view)),
      ),
    ],
    [store, saved, address.view],
  )
  const current = views.find(({ id }) => id === address.view) ?? views[0]
  const changed = useMemo(() => Option.getOrNull(readKept(address.filters)), [address.filters])
  const conditions = changed ?? current?.conditions ?? UNFILTERED
  const fields = useDrawnFields(useMemo(() => fieldsOf(store, items), [store, items]))
  const shown = useMemo(
    () => itemsIn(store, items, conditions, Date.now()),
    [store, items, conditions],
  )
  const counts = useMemo(
    () =>
      new Map(
        views.map((view) => [view.id, itemsIn(store, items, view.conditions, Date.now()).length]),
      ),
    [store, items, views],
  )
  const keep = async (view: View | null, name: string, kept: ReadonlyArray<Condition>) => {
    const done = await save.run({
      payload: {
        id: view?.id ?? null,
        was: view?.version ?? null,
        store: store.id,
        name,
        conditions: saidOf(kept),
      },
      reactivityKeys: REACTIVITY,
    })
    return done?.value ?? null
  }
  const viewOf = (id: string) => views.find((view) => view.id === id)
  return {
    shown,
    bar: {
      views: views.map(({ id, name, builtIn }) => ({
        id,
        name: text(name),
        count: counts.get(id),
        own: !builtIn,
      })),
      view: current?.id ?? "",
      onView: (view) => change({ view, filters: "" }),
      fields,
      // What is in a space is not for me to write here: it stays, whatever I ask besides.
      conditions: conditions.filter((one) => !isOfSpace(one)),
      onConditions: (next) =>
        change({ filters: writeKept([...conditions.filter(isOfSpace), ...next]) }),
      changed: changed !== null && JSON.stringify(changed) !== JSON.stringify(current?.conditions),
      onReset: () => change({ filters: "" }),
      onSave: async (id) => {
        const view = viewOf(id)
        if (view === undefined) return
        const here = stayed()
        const kept = await keep(view, text(view.name), conditions)
        if (kept !== null && here()) change({ filters: "" })
      },
      onSaveAs: async (name) => {
        const here = stayed()
        const view = await keep(null, name, conditions)
        if (view !== null && here()) change({ view, filters: "" })
        return view !== null
      },
      onRename: async (id, name) => {
        const view = viewOf(id)
        return view !== undefined && (await keep(view, name, view.conditions)) !== null
      },
      onRemove: async (id) => {
        const here = stayed()
        const done = await remove.run({ payload: { id }, reactivityKeys: REACTIVITY })
        if (done !== null && id === current?.id && here()) change({ view: "", filters: "" })
      },
    },
  }
}
