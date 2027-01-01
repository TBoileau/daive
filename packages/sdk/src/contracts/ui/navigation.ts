import type { Text } from "@daive/ui/i18n"
import { Schema } from "effect"
import type { Atom } from "effect/reactivity"
import type { IconComponent } from "./look.ts"

/** The categories of the navigation, in their order. Nobody adds one. */
export const NAV_CATEGORIES = [
  "claude",
  "automations",
  "work",
  "knowledge",
  "interfaces",
  "tooling",
  "contributing",
] as const
export const NavCategory = Schema.Literals(NAV_CATEGORIES)
export type NavCategory = typeof NavCategory.Type

/** Where an entry that names no category goes. */
export const FALLBACK_CATEGORY: NavCategory = "work"

/** A count next to an entry. `waiting`: what it counts waits for me. */
export interface NavBadge {
  readonly count: number
  readonly tone: "neutral" | "waiting"
  /** Its source fails: a mark with this sentence instead of a count, never a stale one. */
  readonly unreadable?: Text | undefined
}

/** The button beside an entry or a section: where it leads, named by `label`. */
export interface NavAction {
  readonly label: Text
  readonly icon: IconComponent
  readonly to: string
}

/** An entry of the navigation that leads to a page. */
export interface NavigationEntry {
  readonly label: Text
  /** Required: the collapsed rail shows the icon alone. */
  readonly icon: IconComponent
  /** A page of whoever declares it, `/` without one. */
  readonly path?: string
  readonly category?: NavCategory
  /** Within its category, the lowest first; 100 without one. */
  readonly order?: number
  /** `null`: no badge. */
  readonly badge?: Atom.Atom<NavBadge | null>
  /** The route prefix that makes it active; its own route without one. */
  readonly match?: string
}

/** A section of its own, whose rows come and go; hidden while it has none. */
export interface NavigationSection {
  /** In the namespace of whoever declares it: what its fold is remembered under. */
  readonly id: string
  readonly label: Text
  /** The category it comes after; `FALLBACK_CATEGORY` without one. */
  readonly after?: NavCategory
  readonly entries: Atom.Atom<ReadonlyArray<NavigationEntry>>
  readonly action?: NavAction
}
