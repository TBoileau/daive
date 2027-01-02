import type { TemplateValues } from "@daive/sdk/plugin"
import { gatheredAtom, storesAtom, useLoadable } from "@daive/sdk/web"
import { Loadable } from "@daive/ui"
import { useFormatters, useT, useText } from "@daive/ui/i18n/react"
import { useMemo } from "react"
import {
  type Catalog,
  catalogProblem,
  dataOf,
  fieldsIn,
  readsOf,
  type Words,
} from "../shared/catalog.ts"
import { TemplatesMessages } from "../shared/messages.ts"

/** What a template of the catalog shows with `values`, as its code gets it, and what describes it. */
export const useStoreData = (catalog: Catalog, values: TemplateValues) => {
  const t = useT(TemplatesMessages)
  const text = useText()
  const f = useFormatters()
  // By what is in them: an object made again is the same inputs.
  const key = JSON.stringify([catalog.inputs, catalog.reads, values])
  const gathered = useLoadable(gatheredAtom(readsOf(catalog, values)))
  const stores = useLoadable(storesAtom)
  const made = useMemo(() => {
    if (gathered.value === undefined || stores.value === undefined) return null
    const say: Words = {
      text,
      number: f.number,
      date: f.date,
      yesNo: (value) => t(value ? "yes" : "no"),
    }
    const problem = catalogProblem(catalog, stores.value)
    if (problem !== null) return { problem: text(problem) }
    return {
      problem: null,
      data: dataOf(catalog, values, gathered.value, stores.value, say),
      fields: fieldsIn(catalog, stores.value),
    }
  }, [key, gathered.value, stores.value, text, f, t])
  const retry = () => {
    gathered.retry()
    if (stores.state._tag === "Failed") stores.retry()
  }
  const shown = made?.problem === null ? made : undefined
  const read = gathered.state
  const state: Loadable<NonNullable<typeof shown>> =
    // Before what was read: with an input that is gone, it would be all of them.
    typeof made?.problem === "string"
      ? Loadable.failed(made.problem)
      : read._tag === "Failed"
        ? Loadable.failed(
            read.error,
            shown === undefined || read.previous === undefined
              ? undefined
              : { value: shown, at: read.previous.at },
          )
        : shown !== undefined
          ? Loadable.ready(shown)
          : stores.state._tag === "Failed"
            ? Loadable.failed(stores.state.error)
            : Loadable.loading
  return { state, retry }
}
