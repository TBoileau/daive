import { hasWords, oneOf } from "@daive/sdk/web"
import type { Condition } from "@daive/sdk/work"
import { itemsIn } from "@daive/sdk/work"
import { type Issue, STATE_TYPES, type StateType } from "../shared/issue.ts"
import { issuesStore } from "../shared/store.ts"

const LAYOUTS = ["list", "board"] as const

/** What the address says beside the view and its filters. */
export interface Shown {
  readonly layout: (typeof LAYOUTS)[number]
  readonly search: string
}

export const shownIn = (query: URLSearchParams): Shown => ({
  layout: oneOf(LAYOUTS, query.get("layout"), "list"),
  search: query.get("search") ?? "",
})

export const searched = (all: ReadonlyArray<Issue>, search: string) =>
  all.filter(({ key, title, labels }) => hasWords([key, title, ...labels], search))

/** The states that `conditions` let through: the columns of the board. */
export const statesIn = (conditions: ReadonlyArray<Condition>): ReadonlyArray<StateType> => {
  const state = issuesStore.fields.filter(({ name }) => name === "state")
  return itemsIn(
    { fields: state.map((field) => ({ ...field, read: (type: StateType) => type })) },
    STATE_TYPES,
    conditions.filter(({ field }) => field === "state"),
    0,
  )
}
