import {
  FALLBACK_CATEGORY,
  NAV_CATEGORIES,
  type NavBadge,
  type NavCategory,
  type NavigationEntry,
} from "@daive/sdk/contracts/ui"
import { Atom } from "effect/reactivity"

export type PlacedEntry = NavigationEntry & { readonly href: string }

/** Entries under one title, in their order; the first group has none. */
export interface NavGroup {
  readonly category: NavCategory | null
  readonly entries: ReadonlyArray<PlacedEntry>
}

const byOrder = (a: PlacedEntry, b: PlacedEntry) => (a.order ?? 100) - (b.order ?? 100)

/** `top` first and untitled, then the categories that have an entry. */
export const navGroups = (
  top: ReadonlyArray<PlacedEntry>,
  others: ReadonlyArray<PlacedEntry>,
): ReadonlyArray<NavGroup> =>
  [
    { category: null, entries: top.toSorted(byOrder) },
    ...NAV_CATEGORIES.map((category) => ({
      category,
      entries: others
        .filter((entry) => (entry.category ?? FALLBACK_CATEGORY) === category)
        .toSorted(byOrder),
    })),
  ].filter((group) => group.entries.length > 0)

/** The badges of the entries that have one, by address. */
export const badgesAtom = (entries: ReadonlyArray<PlacedEntry>) =>
  Atom.make(
    (get): ReadonlyMap<string, NavBadge | null> =>
      new Map(
        entries.flatMap(({ href, badge }) => (badge === undefined ? [] : [[href, get(badge)]])),
      ),
  )
