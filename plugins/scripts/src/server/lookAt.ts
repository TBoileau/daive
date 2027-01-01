import { createHash } from "node:crypto"
import { readFile, realpath } from "node:fs/promises"
import { isBuiltin } from "node:module"
import { basename, dirname, join, relative, resolve, sep } from "node:path"
import type { Text } from "@daive/sdk/i18n"
import { Effect } from "effect"
import { ScriptsMessages } from "../shared/messages.ts"
import { importsIn } from "./imports.ts"

/** What Daive gives to every script: see `scriptHost`. */
const GIVEN = "@daive/sdk/script"

const orNull = (asked: () => Promise<string>) =>
  Effect.orElseSucceed(
    Effect.tryPromise(() => asked()),
    () => null,
  )

/**
 * A mark of a script and of all it imports, and why only a person may start it: it imports what
 * cannot be followed, so it could run something else without its mark changing.
 */
export const lookAt = Effect.fn("lookAt")(function* (
  projectFolder: string,
  script: { readonly file: string; readonly source: string; readonly version: string },
) {
  const project = (yield* orNull(() => realpath(projectFolder))) ?? projectFolder

  /**
   * Whether a package is installed for `from` from outside of the project. One of its own changes
   * with a pull, as a file does, and where its code is depends on its `package.json`.
   */
  const isInstalled = Effect.fnUntraced(function* (name: string, from: string) {
    const [first = "", second = ""] = name.split("/")
    const folder = join("node_modules", first, first.startsWith("@") ? second : "")
    for (let at = dirname(from); ; at = dirname(at)) {
      const real = yield* orNull(() => realpath(join(at, folder)))
      if (real !== null) {
        const inside = relative(project, real).split(sep)
        return inside[0] === ".." || inside.includes("node_modules")
      }
      if (at === dirname(at)) return false
    }
  })

  const first = resolve(projectFolder, script.file)
  const hash = createHash("sha256").update(`${script.version}\0`)
  const seen = new Set([first])
  const pending = [{ file: first, content: script.source }]
  let unfollowed: string | null = null
  for (const one of pending) {
    hash.update(`${relative(projectFolder, one.file)}\0${one.content}\0`)
    const { names, unseen } = yield* Effect.promise(() => importsIn(one.file, one.content))
    unfollowed ??= unseen
    for (const imported of names) {
      if (imported === GIVEN) continue
      if (!/^\.{0,2}\//.test(imported)) {
        const known = isBuiltin(imported) || (yield* isInstalled(imported, one.file))
        if (!known) unfollowed ??= imported
        continue
      }
      const next = resolve(dirname(one.file), imported)
      if (seen.has(next)) continue
      seen.add(next)
      const text = yield* orNull(() => readFile(next, "utf8"))
      if (text === null) unfollowed ??= basename(imported)
      else pending.push({ file: next, content: text })
    }
  }
  const neverAlone: Text | null =
    unfollowed === null ? null : ScriptsMessages.text("neverAlone", { name: unfollowed })
  return { digest: hash.digest("hex"), neverAlone }
})
