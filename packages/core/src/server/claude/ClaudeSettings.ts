import { Failure } from "@daive/sdk/plugin"
import { Context, Effect, Equal, FileSystem, Layer, Path, Redacted, Semaphore } from "effect"
import type {
  ClaudeSettingsChange,
  ClaudeSettingsDocument,
  ClaudeSettingsView,
} from "../../shared/claudeSettings.ts"
import {
  CLAUDE_SETTINGS_FILE_NAME,
  formatClaudeSettings,
  maskClaudeSettings,
  type ParsedClaudeSettings,
  parseClaudeSettings,
  patchClaudeSettings,
  secretsOf,
  unmaskClaudeSettings,
} from "./claudeSettingsFile.ts"

const stateOf = (parsed: ParsedClaudeSettings): ClaudeSettingsView["state"] => {
  if (parsed._tag !== "Present") return parsed
  const { shown, hidden } = maskClaudeSettings(parsed.document)
  return { _tag: "Present", document: shown, hidden }
}

/**
 * Whether what a change replaces is still as it was when the change was made. The rest of the file
 * may have changed: it is kept.
 */
const stillHolds = (
  shown: ClaudeSettingsDocument,
  on: ClaudeSettingsDocument,
  change: ClaudeSettingsChange,
) =>
  change._tag === "Replace"
    ? Equal.equals(shown, on)
    : Object.entries(change.patch).every(([key, value]) => {
        const now = shown[key] ?? null
        return Equal.equals(now, on[key] ?? null) || Equal.equals(now, value)
      })

/** A change, the document it was made on, and the secrets of `env` it sets or removes. */
export interface ClaudeSettingsSave {
  readonly on: ClaudeSettingsDocument
  readonly change: ClaudeSettingsChange
  readonly secrets: Readonly<Record<string, Redacted.Redacted<string> | null>>
}

/**
 * Claude Code's own `settings.json`, the one of its terminal too. Read each time it is asked: a
 * person, an editor and Claude Code write it as well. The secrets of its `env` never leave here.
 */
export class ClaudeSettings extends Context.Service<
  ClaudeSettings,
  {
    readonly read: Effect.Effect<ClaudeSettingsView>
    /** Refused, and nothing written, when what it replaces changed since, or the file does not parse. */
    readonly save: (save: ClaudeSettingsSave) => Effect.Effect<void, Failure>
  }
>()("@daive/core/ClaudeSettings") {
  static readonly layer = (folder: string) =>
    Layer.effect(
      ClaudeSettings,
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem
        const { dirname, join, resolve } = yield* Path.Path
        const path = join(folder, CLAUDE_SETTINGS_FILE_NAME)
        const writing = yield* Semaphore.make(1)

        const now = fs.readFileString(path).pipe(
          Effect.map((text): string | null => text),
          // Unreadable is never taken for missing: a save would overwrite what it holds.
          Effect.catch((error) =>
            error.reason._tag === "NotFound" ? Effect.succeed(null) : Effect.fail(error),
          ),
          Effect.map(parseClaudeSettings),
          Effect.orElseSucceed(() => ({ _tag: "Broken", line: null, notObject: false }) as const),
        )

        /** Where the file is, or where it links to: a dotfiles repository keeps its link. */
        const target = fs.realPath(path).pipe(
          Effect.catch(() =>
            fs.readLink(path).pipe(
              Effect.map((link) => resolve(dirname(path), link)),
              Effect.orElseSucceed(() => path),
            ),
          ),
        )

        /** Whole or not at all, with the mode it had; mine alone when it is new and holds a secret. */
        const write = Effect.fnUntraced(function* (document: ClaudeSettingsDocument) {
          const file = yield* target
          yield* fs.makeDirectory(dirname(file), { recursive: true })
          const mode = yield* fs.stat(file).pipe(
            Effect.map((info) => info.mode & 0o777),
            Effect.orElseSucceed(() => (secretsOf(document).size > 0 ? 0o600 : 0o644)),
          )
          const next = `${file}.daive-new`
          yield* fs.remove(next, { force: true })
          yield* fs.writeFileString(next, formatClaudeSettings(document), { mode })
          yield* fs
            .rename(next, file)
            .pipe(Effect.tapError(() => Effect.ignore(fs.remove(next, { force: true }))))
        })

        return ClaudeSettings.of({
          read: Effect.map(now, (parsed) => ({ path, state: stateOf(parsed) })),
          save: Effect.fn("ClaudeSettings.save")(
            function* ({ on, change, secrets }) {
              const given: Record<string, string | null> = {}
              for (const [name, secret] of Object.entries(secrets)) {
                given[name] = secret === null ? null : Redacted.value(secret)
                if (given[name]?.trim() === "") {
                  return yield* Failure.of(`The value of ${name} is empty.`)
                }
              }
              const parsed = yield* now
              if (parsed._tag === "Broken") {
                return yield* Failure.of(
                  "The file is not a valid JSON object: fix it in an editor, then come back here.",
                )
              }
              const previous = parsed._tag === "Present" ? parsed.document : null
              const shown = previous === null ? {} : maskClaudeSettings(previous).shown
              if (!stillHolds(shown, on, change)) {
                return yield* Failure.of("The file changed since: make the change again.")
              }
              const next =
                change._tag === "Patch" ? patchClaudeSettings(shown, change.patch) : change.document
              yield* write(unmaskClaudeSettings(next, previous, given)).pipe(
                // Its reason may name the path, never what the file holds.
                Effect.mapError((error) =>
                  Failure.of(`Claude Code's settings could not be written: ${error.message}`),
                ),
              )
            },
            (saving) => writing.withPermits(1)(saving),
          ),
        })
      }),
    )
}
