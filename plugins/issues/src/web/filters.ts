import { hasWords, oneOf } from "@daive/sdk/web"
import { type Issue, isOpen } from "../shared/issue.ts"

const SHOWN = ["mine", "open", "all"] as const
const VIEWS = ["list", "board"] as const

export interface Filters {
  readonly show: (typeof SHOWN)[number]
  readonly view: (typeof VIEWS)[number]
  /** A source, or "" for all of them. */
  readonly source: string
  readonly search: string
}

export const filtersIn = (query: URLSearchParams): Filters => ({
  show: oneOf(SHOWN, query.get("show"), "open"),
  view: oneOf(VIEWS, query.get("view"), "list"),
  source: query.get("source") ?? "",
  search: query.get("search") ?? "",
})

/** The issues `filters` lets through. */
export const filtered = (all: ReadonlyArray<Issue>, { show, source, search }: Filters) =>
  all.filter(
    (issue) =>
      (show === "all" || (isOpen(issue.state.type) && (show === "open" || issue.mine))) &&
      (source === "" || issue.source === source) &&
      hasWords([issue.key, issue.title, ...issue.labels], search),
  )
