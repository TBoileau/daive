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
