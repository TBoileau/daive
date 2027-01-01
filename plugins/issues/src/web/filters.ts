import { hasWords, oneOf } from "@daive/sdk/web"
import type { Condition } from "@daive/sdk/work"
import { itemsIn } from "@daive/sdk/work"
import { type Issue, LAYOUTS, type Layout, STATE_TYPES, type StateType } from "../shared/issue.ts"
import { issuesStore } from "../shared/store.ts"

/** What the address says beside the view and its filters. */
export interface Shown {
  readonly layout: Layout
  readonly search: string
}

export const shownIn = (query: URLSearchParams): Shown => ({
  layout: oneOf(LAYOUTS, query.get("layout"), "list"),
  search: query.get("search") ?? "",
})

export const searched = (all: ReadonlyArray<Issue>, search: string) =>
  all.filter(({ key, title, labels }) => hasWords([key, title, ...labels], search))

export interface ProgressOf {
  readonly project: string | null
  readonly milestone: string | null
}

/** What counts in how far a project or a milestone is: all but what was canceled. */
export const countedIn = ({ project, milestone }: ProgressOf): ReadonlyArray<Condition> => [
  { field: "state", operator: "isNot", values: ["canceled"] },
  ...Object.entries({ project, milestone }).flatMap(([field, value]) =>
    value === null ? [] : [{ field, operator: "is" as const, values: [value] }],
  ),
]

export const progressOf = (all: ReadonlyArray<Issue>, of: ProgressOf) => {
  const counted = itemsIn(issuesStore, all, countedIn(of), 0)
  const count = (type: StateType) => counted.filter(({ state }) => state.type === type).length
  const [done, started] = [count("done"), count("started")]
  return { all: counted.length, done, started, left: counted.length - done - started }
}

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
