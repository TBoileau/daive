/** One word that names a file, a branch or a folder: `ENG-12 The cart` is `eng-12-the-cart`. */
export const slugOf = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50)
    .replace(/-+$/, "")

/** Whether every word searched is in one of `parts`. */
export const hasWords = (parts: ReadonlyArray<string>, search: string) => {
  const text = parts.join(" ").toLowerCase()
  return search
    .toLowerCase()
    .split(/\s+/)
    .every((word) => text.includes(word))
}
