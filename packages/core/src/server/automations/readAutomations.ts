import { createHash } from "node:crypto"
import { isBuiltin } from "node:module"
import type { Text } from "@daive/sdk/i18n"
import { Failure } from "@daive/sdk/plugin"
import { Effect, FileSystem, Path } from "effect"
import type { Automation, AutomationKind } from "../../shared/automations.ts"
import { AutomationsMessages } from "../../shared/automationsMessages.ts"
import { importsIn, importsUnseen, parseAutomation } from "./automationFile.ts"

const FOLDERS = [
  { kind: "agent", folder: "daive/agents", extension: ".md" },
  { kind: "script", folder: "daive/scripts", extension: ".ts" },
] as const satisfies ReadonlyArray<{ kind: AutomationKind; folder: string; extension: string }>

/** What the files of the project declare, read each time: I may be writing one now. */
export const makeReadAutomations = Effect.fn("makeReadAutomations")(function* (
  projectFolder: string,
) {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path

  /**
   * Whether a package is installed for `from` from outside of the project. One of its own changes
   * with a pull, as a file does, and where its code is depends on its `package.json`.
   */
  const isInstalled = Effect.fnUntraced(function* (name: string, from: string) {
    const [first = "", second = ""] = name.split("/")
    const folder = path.join("node_modules", first, first.startsWith("@") ? second : "")
    const project = yield* Effect.orElseSucceed(fs.realPath(projectFolder), () => projectFolder)
    for (let at = path.dirname(from); ; at = path.dirname(at)) {
      const real = yield* Effect.orElseSucceed(fs.realPath(path.join(at, folder)), () => null)
      if (real !== null) {
        const inside = path.relative(project, real).split(path.sep)
        return inside[0] === ".." || inside.includes("node_modules")
      }
      if (at === path.dirname(at)) return false
    }
  })

  /** Of a file and all it imports, and what it imports that cannot be followed. */
  const digestOf = Effect.fnUntraced(function* (file: string, content: string) {
    const hash = createHash("sha256")
    const seen = new Set([file])
    const pending = [{ file, content }]
    let unfollowed: string | null = null
    for (const one of pending) {
      hash.update(`${path.relative(projectFolder, one.file)}\0${one.content}\0`)
      if (importsUnseen(one.content)) unfollowed ??= "import()"
      for (const imported of importsIn(one.content)) {
        if (!/^\.{0,2}\//.test(imported)) {
          const known = isBuiltin(imported) || (yield* isInstalled(imported, one.file))
          if (!known) unfollowed ??= imported
          continue
        }
        const next = path.resolve(path.dirname(one.file), imported)
        if (seen.has(next)) continue
        seen.add(next)
        const text = yield* Effect.orElseSucceed(fs.readFileString(next), () => null)
        if (text === null) unfollowed ??= imported
        else pending.push({ file: next, content: text })
      }
    }
    return { digest: hash.digest("hex"), unfollowed }
  })

  return Effect.gen(function* () {
    const automations: Array<Automation> = []
    const problems: Array<{ readonly file: string; readonly problem: Text }> = []
    for (const { kind, folder, extension } of FOLDERS) {
      const names = yield* Effect.orElseSucceed(
        fs.readDirectory(path.join(projectFolder, folder)),
        (): Array<string> => [],
      )
      for (const entry of names.toSorted()) {
        if (!entry.endsWith(extension) || entry.endsWith(".d.ts") || entry.includes(".test.")) {
          continue
        }
        const file = `${folder}/${entry}`
        const whole = path.join(projectFolder, file)
        const read = yield* Effect.gen(function* () {
          const content = yield* Effect.mapError(fs.readFileString(whole), Failure.from)
          const parsed = parseAutomation(kind, entry.slice(0, -extension.length), file, content)
          if (parsed instanceof Failure) return yield* parsed
          // What an agent reads is told to it as data: only its own file says what it does.
          const { digest, unfollowed } =
            kind === "script"
              ? yield* digestOf(whole, content)
              : { digest: createHash("sha256").update(content).digest("hex"), unfollowed: null }
          const neverAlone =
            unfollowed === null
              ? null
              : AutomationsMessages.text("neverAlone", { name: unfollowed })
          return { ...parsed, digest, neverAlone }
        }).pipe(Effect.result)
        if (read._tag === "Success") automations.push(read.success)
        else problems.push({ file, problem: read.failure.reason })
      }
    }
    return { automations, problems }
  })
})
