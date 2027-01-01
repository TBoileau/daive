import { useSyncExternalStore } from "react"

const listeners = new Set<() => void>()
const tell = () => {
  for (const listener of listeners) listener()
}

const subscribe = (listener: () => void) => {
  if (listeners.size === 0) window.addEventListener("popstate", tell)
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) window.removeEventListener("popstate", tell)
  }
}

/** Goes to an address of the app without loading it again. */
export const navigate = (to: string, { replace = false } = {}) => {
  history[replace ? "replaceState" : "pushState"](null, "", to)
  tell()
}

const readPath = () => location.pathname
const readSearch = () => location.search

/** The path shown now. A plain link of the app is enough to change it. */
export const usePath = () => useSyncExternalStore(subscribe, readPath, readPath)

/** The query of the address shown now: `?view=mine`. */
export const useSearch = () =>
  new URLSearchParams(useSyncExternalStore(subscribe, readSearch, readSearch))

/** Whether I am still where I was: an answer that comes late must not take me back. */
export const stayed = () => {
  const { pathname, search } = location
  return () => location.pathname === pathname && location.search === search
}

/** One of `known`, as an address gives it. */
export const oneOf = <V extends string>(
  known: ReadonlyArray<V>,
  given: string | null,
  otherwise: V,
) => known.find((value) => value === given) ?? otherwise

/** What a list shows, kept in the address of its page: a link opens the same one. */
export const useFilters = <F extends { readonly [Name in keyof F]: string }>(
  read: (query: URLSearchParams) => F,
) => {
  const filters = read(useSearch())
  const change = (next: Partial<F>) => {
    // What is not changed stays as the address has it now: this may come late.
    const query = new URLSearchParams(location.search)
    for (const [name, value] of Object.entries<string>(next as Record<string, string>)) {
      if (value === "") query.delete(name)
      else query.set(name, value)
    }
    navigate(`${location.pathname}?${query}`, { replace: true })
  }
  return [filters, change] as const
}

/** Whether every word searched is in one of `parts`. */
export const hasWords = (parts: ReadonlyArray<string>, search: string) => {
  const text = parts.join(" ").toLowerCase()
  return search
    .toLowerCase()
    .split(/\s+/)
    .every((word) => text.includes(word))
}
