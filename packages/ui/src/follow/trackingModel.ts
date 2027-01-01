import type { BoardPlace } from "../data/boardModel.ts"

/** Where a thing is in a longer work, in the order the work is done. */
export interface TrackedPlace {
  readonly key: string
  readonly state: string
}

/** The same order with one put at a place of a column: before what is there, or after its last. */
export const trackedMove = (
  places: ReadonlyArray<TrackedPlace>,
  key: string,
  { column, index }: BoardPlace,
): ReadonlyArray<TrackedPlace> => {
  const moved = places.find((place) => place.key === key)
  if (moved === undefined) return places
  const rest = places.filter((place) => place.key !== key)
  const there = rest.filter(({ state }) => state === column)
  const next = there[index]
  const last = there.at(-1)
  const at =
    next !== undefined
      ? rest.indexOf(next)
      : last !== undefined
        ? rest.indexOf(last) + 1
        : // Nothing is there to stand by: it keeps its turn.
          places.indexOf(moved)
  return [...rest.slice(0, at), { ...moved, state: column }, ...rest.slice(at)]
}

/** The same places in the order of `keys`. */
export const trackedOrder = <T extends TrackedPlace>(
  places: ReadonlyArray<T>,
  keys: ReadonlyArray<string>,
): ReadonlyArray<T> => keys.flatMap((key) => places.find((place) => place.key === key) ?? [])
