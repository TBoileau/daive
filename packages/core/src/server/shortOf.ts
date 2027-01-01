/** Enough of a `randomUUID` to be the only one that starts so, and to be read in a sentence. */
export const shortOf = (id: string) => id.slice(0, 8)

/** The one a reference points at: by the start of its id, or all of it. */
export const byShort = <A extends { readonly id: string }>(all: ReadonlyArray<A>, id: string) =>
  all.find((one) => shortOf(one.id) === id || one.id === id)
