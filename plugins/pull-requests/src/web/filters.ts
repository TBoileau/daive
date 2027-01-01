import { navigate, useSearch } from "@daive/sdk/web"
import type { PullRequest } from "../shared/pullRequest.ts"
import { askOf } from "../shared/rules.ts"

const SHOWN = ["waiting", "open", "all"] as const

export interface Filters {
  readonly show: (typeof SHOWN)[number]
  readonly search: string
}

/** What the list shows, kept in the address: a link opens the same one. */
export const useFilters = () => {
  const query = useSearch()
  const filters: Filters = {
    show: SHOWN.find((value) => value === query.get("show")) ?? "open",
    search: query.get("search") ?? "",
  }
  const change = (next: Partial<Filters>) => {
    const kept = Object.entries({ ...filters, ...next }).filter(([, value]) => value !== "")
    navigate(`/pull-requests?${new URLSearchParams(kept)}`, { replace: true })
  }
  return [filters, change] as const
}

/** Those `filters` lets through; every word searched must be there. */
export const filtered = (all: ReadonlyArray<PullRequest>, { show, search }: Filters) => {
  const searched = search.toLowerCase().split(/\s+/)
  return all.filter((pull) => {
    const words = [pull.key, pull.title, pull.branch, pull.author.name].join(" ").toLowerCase()
    return (
      (show === "all" || (show === "open" ? pull.state === "open" : askOf(pull, all) !== null)) &&
      searched.every((word) => words.includes(word))
    )
  })
}
