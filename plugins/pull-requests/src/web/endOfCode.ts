import { type DiffHunk, parsePatch } from "@daive/ui"

/** Enough to know what a comment speaks of. */
const LINES = 10

/** The end of a patch, which is the line a comment is about; `null` when there is none to show. */
export const endOfCode = (patch: string | undefined): DiffHunk | null => {
  const hunk = parsePatch(patch ?? "").at(-1)
  return hunk === undefined ? null : { ...hunk, lines: hunk.lines.slice(-LINES) }
}
