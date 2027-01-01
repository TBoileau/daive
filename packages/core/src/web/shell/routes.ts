import type { NavigationEntry, PageContract, UiContribution } from "@daive/sdk/contracts/ui"

/** A page at its whole address. */
export interface Route {
  /** `core`, or the id of the plugin it comes from. */
  readonly owner: string
  readonly pattern: string
  readonly page: PageContract
}

/** `/items/:id` at `/items/a%20b` gives `{ id: "a b" }`; `null` when it is not that address. */
export const matchPath = (
  pattern: string,
  path: string,
): Readonly<Record<string, string>> | null => {
  const wanted = pattern.split("/").filter(Boolean)
  const given = path.split("/").filter(Boolean)
  const params: Record<string, string> = {}
  for (const [index, segment] of wanted.entries()) {
    if (segment === "*") return { ...params, "*": given.slice(index).join("/") }
    const value = given[index]
    if (value === undefined) return null
    if (segment.startsWith(":")) params[segment.slice(1)] = decode(value)
    else if (segment !== value) return null
  }
  return given.length === wanted.length ? params : null
}

const decode = (segment: string) => {
  try {
    return decodeURIComponent(segment)
  } catch {
    return segment
  }
}

const under = (base: string, path: string) => (path === "/" ? base || "/" : `${base}${path}`)

/** What a contribution of `owner` declares, at the addresses it has in the app. */
export const placed = (owner: string, base: string, contribution: UiContribution) => ({
  routes: (contribution.pages ?? []).map(
    (page): Route => ({ owner, pattern: under(base, page.path), page }),
  ),
  navigation: (contribution.navigation ?? []).map(
    (entry): NavigationEntry & { readonly href: string } => ({
      ...entry,
      href: under(base, entry.path ?? "/"),
    }),
  ),
})

/** The page shown at `path`: the first declared that matches. */
export const routeAt = (routes: ReadonlyArray<Route>, path: string) => {
  for (const route of routes) {
    const params = matchPath(route.pattern, path)
    if (params !== null) return { ...route, params }
  }
  return undefined
}

/** The entry lit at `path`: the one whose address, or `match`, is the longest start of it. */
export const entryAt = <Entry extends { readonly href: string; readonly match?: string }>(
  entries: ReadonlyArray<Entry>,
  path: string,
): Entry | undefined =>
  entries
    .filter(({ href, match = href }) => path === match || path.startsWith(`${match}/`))
    .sort((a, b) => (b.match ?? b.href).length - (a.match ?? a.href).length)[0]
