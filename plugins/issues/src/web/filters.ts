import { navigate, useSearch } from "@daive/sdk/web"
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

const oneOf = <V extends string>(known: ReadonlyArray<V>, given: string | null, otherwise: V) =>
  known.find((value) => value === given) ?? otherwise

/** What the list shows, kept in the address: a link opens the same one. */
export const useFilters = () => {
  const query = useSearch()
  const filters: Filters = {
    show: oneOf(SHOWN, query.get("show"), "open"),
    view: oneOf(VIEWS, query.get("view"), "list"),
    source: query.get("source") ?? "",
    search: query.get("search") ?? "",
  }
  const change = (next: Partial<Filters>) => {
    const kept = Object.entries({ ...filters, ...next }).filter(([, value]) => value !== "")
    navigate(`/issues?${new URLSearchParams(kept)}`, { replace: true })
  }
  return [filters, change] as const
}

const words = ({ key, title, labels }: Issue) => [key, title, ...labels].join(" ").toLowerCase()

/** The issues `filters` lets through; every word searched must be there. */
export const filtered = (all: ReadonlyArray<Issue>, { show, source, search }: Filters) => {
  const searched = search.toLowerCase().split(/\s+/)
  return all.filter(
    (issue) =>
      (show === "all" || (isOpen(issue) && (show === "open" || issue.mine))) &&
      (source === "" || issue.source === source) &&
      searched.every((word) => words(issue).includes(word)),
  )
}
