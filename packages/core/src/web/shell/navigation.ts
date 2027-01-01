import {
  FALLBACK_CATEGORY,
  NAV_CATEGORIES,
  type NavCategory,
  type NavigationEntry,
} from "@daive/sdk/contracts/ui"
import type { Text } from "@daive/sdk/i18n"
import { Atom } from "effect/reactivity"

export type PlacedEntry = NavigationEntry & { readonly href: string }

/** Entries under one title, in their order; the first group has none. */
export interface NavGroup {
  readonly category: NavCategory | null
  readonly entries: ReadonlyArray<PlacedEntry>
}

/** A section whose entries come and go, at the addresses they have in the app. */
export interface PlacedSection {
  readonly id: string
  readonly label: Text
  readonly after: NavCategory
  readonly entries: Atom.Atom<ReadonlyArray<PlacedEntry>>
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

/** What the navigation shows, its badges included. */
export const navigationAtom = (
  groups: ReadonlyArray<NavGroup>,
  sections: ReadonlyArray<PlacedSection>,
) =>
  Atom.make((get) => {
    const read = (entries: ReadonlyArray<PlacedEntry>) =>
      entries.map((entry) => ({ ...entry, badge: entry.badge && get(entry.badge) }))
    const shown = groups.map(({ category, entries }) => ({
      key: category ?? "top",
      title: category,
      entries: read(entries),
    }))
    const moving = sections.map(({ id, label, after, entries }) => ({
      key: id,
      title: label,
      after,
      entries: read(get(entries)),
    }))
    // Where its category would be, when that one has no entry.
    const placeOf = (category: NavCategory | null) =>
      category === null ? -1 : NAV_CATEGORIES.indexOf(category)
    return [
      ...shown.map((group) => ({ ...group, place: placeOf(group.title) })),
      ...moving.map(({ after, ...group }) => ({ ...group, place: placeOf(after) + 0.5 })),
    ]
      .filter(({ entries }) => entries.length > 0)
      .toSorted((a, b) => a.place - b.place)
  })
