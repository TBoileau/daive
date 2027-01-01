/** Where a template is in a grid: in cells, from its top left corner. */
export interface GridPlace {
  readonly id: string
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

/** The smallest a template can be and still be read. */
export interface GridLeast {
  readonly w: number
  readonly h: number
}

/** How many cells wide a grid is. */
export const GRID_COLUMNS = 12
/** The height of a cell, and what is between two, in pixels. */
export const GRID_ROW = 64
export const GRID_GAP = 16
/** Narrower than this, a grid is one column: its templates in the order one reads them. */
export const GRID_NARROW = 640

const ONE: GridLeast = { w: 1, h: 1 }
const between = (value: number, least: number, most: number) =>
  Math.min(Math.max(Math.round(value), least), most)

const shareColumn = (a: GridPlace, b: GridPlace) => a.x < b.x + b.w && b.x < a.x + a.w
const overlap = (a: GridPlace, b: GridPlace) =>
  shareColumn(a, b) && a.y < b.y + b.h && b.y < a.y + a.h

/** As one reads them: line by line. */
export const inReadingOrder = (places: ReadonlyArray<GridPlace>): ReadonlyArray<GridPlace> =>
  places.toSorted((a, b) => a.y - b.y || a.x - b.x)

/** One in the grid, whatever was written. */
const fitted = (place: GridPlace, least: GridLeast = ONE): GridPlace => {
  const w = between(place.w, Math.min(least.w, GRID_COLUMNS), GRID_COLUMNS)
  return {
    ...{ id: place.id, w, h: Math.max(Math.round(place.h), least.h, 1) },
    ...{ x: between(place.x, 0, GRID_COLUMNS - w), y: Math.max(Math.round(place.y), 0) },
  }
}

/** Each as high as those before it let it be: none covers another, and no line is left empty. */
const stacked = (ordered: ReadonlyArray<GridPlace>): ReadonlyArray<GridPlace> => {
  const done: Array<GridPlace> = []
  for (const place of ordered) {
    const y = Math.max(
      0,
      ...done.filter((other) => shareColumn(other, place)).map((other) => other.y + other.h),
    )
    done.push({ ...place, y })
  }
  return done
}

/** What is kept, made right: a file may have been written by hand. */
export const settled = (
  places: ReadonlyArray<GridPlace>,
  leastOf: (id: string) => GridLeast = () => ONE,
): ReadonlyArray<GridPlace> => {
  const each = new Map<string, GridPlace>()
  for (const place of places) {
    if (!each.has(place.id)) each.set(place.id, fitted(place, leastOf(place.id)))
  }
  return stacked(inReadingOrder([...each.values()]))
}

/** The grid with one of them elsewhere: the others make room. */
export const moved = (
  places: ReadonlyArray<GridPlace>,
  id: string,
  to: { readonly x: number; readonly y: number },
): ReadonlyArray<GridPlace> => {
  const before = places.find((place) => place.id === id)
  if (before === undefined) return places
  const place = fitted({ ...before, ...to })
  if (place.x === before.x && place.y === before.y) return places
  const others = inReadingOrder(places.filter((other) => other.id !== id))
  // It goes past another once its leading edge is past the middle of it.
  const edge = place.y > before.y ? place.y + place.h : place.y
  const isBefore = (other: GridPlace) => other.y + other.h / 2 < edge
  return stacked([...others.filter(isBefore), place, ...others.filter((other) => !isBefore(other))])
}

/** The grid with one of them larger or smaller. */
export const resized = (
  places: ReadonlyArray<GridPlace>,
  id: string,
  size: GridLeast,
  least: GridLeast = ONE,
): ReadonlyArray<GridPlace> =>
  settled(
    places.map((place) =>
      place.id === id
        ? fitted({ ...place, w: Math.min(size.w, GRID_COLUMNS - place.x), h: size.h }, least)
        : place,
    ),
  )

/** The grid with one more, in the first hole that takes it. */
export const added = (
  places: ReadonlyArray<GridPlace>,
  id: string,
  size: GridLeast,
): ReadonlyArray<GridPlace> => {
  const all = settled(places)
  if (all.some((place) => place.id === id)) return all
  const bottom = Math.max(0, ...all.map(({ y, h }) => y + h))
  for (let y = 0; y <= bottom; y += 1) {
    for (let x = 0; x + Math.min(size.w, GRID_COLUMNS) <= GRID_COLUMNS; x += 1) {
      const place = fitted({ id, x, y, ...size })
      if (!all.some((other) => overlap(other, place))) return settled([...all, place])
    }
  }
  return all
}

/** The arrows of a keyboard, for one that is moved: up and down go past the next one. */
export const stepped = (
  places: ReadonlyArray<GridPlace>,
  id: string,
  arrow: "left" | "right" | "up" | "down",
): ReadonlyArray<GridPlace> => {
  const place = places.find((one) => one.id === id)
  if (place === undefined) return places
  const near = places.filter((other) => other.id !== id && shareColumn(other, place))
  switch (arrow) {
    case "left":
      return moved(places, id, { x: place.x - 1, y: place.y })
    case "right":
      return moved(places, id, { x: place.x + 1, y: place.y })
    case "up": {
      const above = near.filter(({ y }) => y < place.y)
      const next = above.toSorted((a, b) => b.y - a.y)[0]
      return next === undefined ? places : stacked(besides(places, place, next, 0))
    }
    case "down": {
      const below = near.filter(({ y }) => y > place.y)
      const next = below.toSorted((a, b) => a.y - b.y)[0]
      return next === undefined ? places : stacked(besides(places, place, next, 1))
    }
  }
}

/** All in the order one reads them, `place` put right before `next`, or after it. */
const besides = (
  places: ReadonlyArray<GridPlace>,
  place: GridPlace,
  next: GridPlace,
  after: 0 | 1,
) => {
  const others = inReadingOrder(places).filter(({ id }) => id !== place.id)
  return others.toSpliced(others.findIndex(({ id }) => id === next.id) + after, 0, place)
}

/** In one column, up and down change places with the next one in the order one reads them. */
export const swapped = (
  places: ReadonlyArray<GridPlace>,
  id: string,
  by: -1 | 1,
): ReadonlyArray<GridPlace> => {
  const order = inReadingOrder(places)
  const at = order.findIndex((place) => place.id === id)
  const first = Math.min(at, at + by)
  const [one, other] = [order[first], order[first + 1]]
  if (at < 0 || first < 0 || one === undefined || other === undefined) return places
  // Side by side, they change sides: one line is read from the left.
  const [left, right] = [Math.min(one.x, other.x), Math.max(one.x + one.w, other.x + other.w)]
  const sides = [other, { ...one, x: right - one.w }]
  const ways = [
    [other, one],
    [{ ...other, x: left }, sides[1] ?? one],
    [
      { ...other, x: left },
      { ...one, x: left },
    ],
  ].map((pair) => stacked(order.toSpliced(first, 2, ...pair)))
  const isRead = (grid: ReadonlyArray<GridPlace>) => {
    const read = inReadingOrder(grid).map((place) => place.id)
    return read.indexOf(other.id) < read.indexOf(one.id)
  }
  return ways.find(isRead) ?? places
}

export const sameGrid = (a: ReadonlyArray<GridPlace>, b: ReadonlyArray<GridPlace>) =>
  a.length === b.length &&
  a.every((place) => {
    const other = b.find(({ id }) => id === place.id)
    return (
      other !== undefined &&
      other.x === place.x &&
      other.y === place.y &&
      other.w === place.w &&
      other.h === place.h
    )
  })
