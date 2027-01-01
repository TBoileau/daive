import { arrayMove } from "@dnd-kit/sortable"

/** Narrower, a conversation is no longer read at ease. */
const READABLE = 380
const GAP = 12

/** How many tiles are read at ease side by side. */
export const roomFor = (width: number): number =>
  Math.max(1, Math.floor((width + GAP) / (READABLE + GAP)))

/** The columns of a wall: what is asked, as far as its tiles stay readable. */
export const columnsFor = (asked: "auto" | number, tiles: number, room: number | null): number => {
  // Four tiles are two by two, not three and one.
  const wanted = asked === "auto" ? Math.ceil(Math.sqrt(tiles)) : asked
  return Math.max(1, Math.min(wanted, room ?? 4, Math.max(1, tiles)))
}

/** The keys once `key` is at `to`; `null` when it is already there, or there is no such place. */
export const movedTile = (
  keys: ReadonlyArray<string>,
  key: string,
  to: number,
): ReadonlyArray<string> | null => {
  const from = keys.indexOf(key)
  if (from === -1 || to < 0 || to >= keys.length || to === from) return null
  return arrayMove([...keys], from, to)
}
