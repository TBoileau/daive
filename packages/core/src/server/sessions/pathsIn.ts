import { readdir, stat } from "node:fs/promises"
import { join, resolve } from "node:path"
import { Effect } from "effect"
import { atHome } from "../atHome.ts"

/** How many a list shows: I type more to find another. */
const SHOWN = 50

/** What is at a path as it is typed, from `folder`: `src/ap` gives what starts so in `src`. */
export const pathsIn = (folder: string, typed: string) =>
  Effect.promise(async () => {
    const cut = typed.lastIndexOf("/") + 1
    const [parent, start] = [typed.slice(0, cut), typed.slice(cut)]
    if (start === "..") return [{ path: `${parent}../`, folder: true }]
    const at = resolve(folder, atHome(parent))
    const entries = await readdir(at, { withFileTypes: true }).catch(() => [])
    const shown = entries
      .filter(
        ({ name }) =>
          name.toLowerCase().startsWith(start.toLowerCase()) &&
          // What is hidden is asked for, by its dot.
          (start.startsWith(".") || !name.startsWith(".")),
      )
      .toSorted((a, b) => a.name.localeCompare(b.name))
    const found = await Promise.all(
      shown.map(async (entry) => {
        const isFolder = entry.isSymbolicLink()
          ? await stat(join(at, entry.name)).then(
              (real) => real.isDirectory(),
              () => false,
            )
          : entry.isDirectory()
        return { path: `${parent}${entry.name}${isFolder ? "/" : ""}`, folder: isFolder }
      }),
    )
    return [...found.filter((one) => one.folder), ...found.filter((one) => !one.folder)].slice(
      0,
      SHOWN,
    )
  })
