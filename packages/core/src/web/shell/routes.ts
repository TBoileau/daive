import {
  FALLBACK_CATEGORY,
  type NavigationEntry,
  type PageContract,
  type UiContribution,
} from "@daive/sdk/contracts/ui"
import { viewHref } from "@daive/sdk/work"
import { Atom } from "effect/reactivity"
import type { PlacedSection } from "./navigation.ts"

/** A page at its whole address. */
export interface Route {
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

/** What a contribution declares, at the addresses it has in the app. */
export const placed = (base: string, contribution: UiContribution) => ({
  routes: (contribution.pages ?? []).map(
    (page): Route => ({ pattern: under(base, page.path), page }),
  ),
  navigation: (contribution.navigation ?? []).map(
    (entry): NavigationEntry & { readonly href: string } => ({
      ...entry,
      href: under(base, entry.path ?? "/"),
    }),
  ),
  sections: (contribution.navigationSections ?? []).map(
    ({ id, label, after = FALLBACK_CATEGORY, entries }): PlacedSection => ({
      ...{ id: `${base}/${id}`, label, after },
      entries: Atom.make((get) =>
        get(entries).map((entry) => ({ ...entry, href: under(base, entry.path ?? "/") })),
      ),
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

/**
 * The entry lit at `path`: the one whose address, or `match`, is the longest start of it. One
 * with a view in its address is lit on that view alone.
 */
export const entryAt = <Entry extends { readonly href: string; readonly match?: string }>(
  entries: ReadonlyArray<Entry>,
  path: string,
  view: string | null = null,
): Entry | undefined =>
  entries.find(({ href }) => view !== null && href === viewHref({ href: path }, view)) ??
  entries
    .filter(({ href, match = href }) => path === match || path.startsWith(`${match}/`))
    .sort((a, b) => (b.match ?? b.href).length - (a.match ?? a.href).length)[0]
