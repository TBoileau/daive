/** The cards of each column, by id, in order. */
export type BoardOrder = Readonly<Record<string, ReadonlyArray<string>>>

export interface BoardPlace {
  readonly column: string
  readonly index: number
}

/** Where a card is; `null` when no column holds it. */
export const placeOf = (order: BoardOrder, id: string): BoardPlace | null => {
  for (const [column, ids] of Object.entries(order)) {
    const index = ids.indexOf(id)
    if (index !== -1) return { column, index }
  }
  return null
}

/** The same order with the card taken from where it is and put at `to`, inside the bounds. */
export const moveCard = (order: BoardOrder, id: string, to: BoardPlace): BoardOrder => {
  const from = placeOf(order, id)
  if (from === null || order[to.column] === undefined) return order
  const without = (ids: ReadonlyArray<string>) => ids.filter((one) => one !== id)
  const target = without(order[to.column] ?? [])
  const index = Math.min(target.length, Math.max(0, to.index))
  return {
    ...order,
    [from.column]: without(order[from.column] ?? []),
    [to.column]: [...target.slice(0, index), id, ...target.slice(index)],
  }
}

/** Where an arrow takes a lifted card: a place up or down, or the next column at the same height. */
export const arrowPlace = (
  order: BoardOrder,
  columns: ReadonlyArray<string>,
  id: string,
  key: string,
): BoardPlace | null => {
  const from = placeOf(order, id)
  if (from === null) return null
  if (key === "ArrowUp") return from.index === 0 ? null : { ...from, index: from.index - 1 }
  if (key === "ArrowDown") {
    return from.index >= (order[from.column]?.length ?? 0) - 1
      ? null
      : { ...from, index: from.index + 1 }
  }
  const step = key === "ArrowLeft" ? -1 : key === "ArrowRight" ? 1 : 0
  const column = columns[columns.indexOf(from.column) + step]
  if (step === 0 || column === undefined) return null
  return { column, index: Math.min(from.index, order[column]?.length ?? 0) }
}
