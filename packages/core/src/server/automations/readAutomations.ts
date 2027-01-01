import { createHash } from "node:crypto"
import type { Text } from "@daive/sdk/i18n"
import { Failure } from "@daive/sdk/plugin"
import { Effect, FileSystem, Path } from "effect"
import type { Automation, AutomationKind } from "../../shared/automations.ts"
import { importsIn, parseAutomation } from "./automationFile.ts"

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

  /** Of a file and all it imports: what runs is what I read. */
  const digestOf = Effect.fnUntraced(function* (file: string, content: string) {
    const hash = createHash("sha256")
    const seen = new Set([file])
    const pending = [{ file, content }]
    for (const one of pending) {
      hash.update(`${path.relative(projectFolder, one.file)}\0${one.content}\0`)
      for (const imported of importsIn(one.content)) {
        const next = path.resolve(path.dirname(one.file), imported)
        if (seen.has(next)) continue
        seen.add(next)
        // One that cannot be read says so when the script runs.
        const text = yield* Effect.orElseSucceed(fs.readFileString(next), () => "")
        pending.push({ file: next, content: text })
      }
    }
    return hash.digest("hex")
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
          const digest =
            kind === "script"
              ? yield* digestOf(whole, content)
              : createHash("sha256").update(content).digest("hex")
          return { ...parsed, digest }
        }).pipe(Effect.result)
        if (read._tag === "Success") automations.push(read.success)
        else problems.push({ file, problem: read.failure.reason })
      }
    }
    return { automations, problems }
  })
})
