import { hasWords, oneOf } from "@daive/sdk/web"
import type { PullRequest } from "../shared/pullRequest.ts"
import { askOf } from "../shared/rules.ts"

const SHOWN = ["waiting", "open", "all"] as const

export interface Filters {
  readonly show: (typeof SHOWN)[number]
  readonly search: string
}

export const filtersIn = (query: URLSearchParams): Filters => ({
  show: oneOf(SHOWN, query.get("show"), "open"),
  search: query.get("search") ?? "",
})

/** Those `filters` lets through. */
export const filtered = (all: ReadonlyArray<PullRequest>, { show, search }: Filters) =>
  all.filter(
    (pull) =>
      (show === "all" || (show === "open" ? pull.state === "open" : askOf(pull, all) !== null)) &&
      hasWords([pull.key, pull.title, pull.branch, pull.author.name], search),
  )
