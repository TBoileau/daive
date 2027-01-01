import type { Text } from "@daive/ui/i18n"
import type { AsyncResult, Atom } from "effect/reactivity"
import type { IconComponent } from "./look.ts"

/** A result of the command palette. */
export interface PaletteItem {
  /** Stable, for the recent ones. */
  readonly key: string
  readonly title: string | Text
  readonly meta?: string | Text
  readonly icon?: IconComponent
  readonly keywords?: ReadonlyArray<string>
  readonly href?: string
  readonly run?: () => void
}

/** A group of the command palette, searched as the person types. */
export interface PaletteProvider {
  /** In the namespace of whoever declares it, e.g. `issues.open`. */
  readonly id: string
  readonly group: Text
  readonly icon: IconComponent
  /** 0: shown on open. */
  readonly minQuery?: number
  /** One atom per query: the palette unmounts the atom of an old one, which cancels its search. */
  readonly search: (
    query: string,
  ) => Atom.Atom<AsyncResult.AsyncResult<ReadonlyArray<PaletteItem>, unknown>>
}
