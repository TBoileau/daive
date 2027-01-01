import type { Text } from "@daive/ui/i18n"

/** A keyboard shortcut, listed in the `?` sheet. */
export interface ShortcutSpec {
  readonly id: string
  /** `mod+k`, `?`, `g s` (a sequence), `x`; physical keys as `digit1`, `f8`, `right-meta`. */
  readonly keys: ReadonlyArray<string>
  readonly scope: "global" | "list" | "target" | "editor"
  readonly group: Text
  readonly label: Text
  /** The press; with `onRelease`, its start. */
  readonly run: () => void
  /** The end of the press, once per press; a key held down then does not run `run` again. */
  readonly onRelease?: ((held: HeldKey) => void) | undefined
  /** A key held: it also works in a text field. A modifier alone is bound only this way. */
  readonly hold?: boolean | undefined
}

/** How a press of a shortcut with `onRelease` ended. */
export interface HeldKey {
  readonly heldMs: number
  /** Ended by losing the focus, the page or the shortcut, not by the key coming up. */
  readonly lost: boolean
  /** Another key was pressed meanwhile. */
  readonly used: boolean
  /** A click was made meanwhile. */
  readonly clicked: boolean
}
