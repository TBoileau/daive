import { createHash } from "node:crypto"
import { watch } from "node:fs"
import { Failure } from "@daive/sdk/plugin"
import { type FileFolder, ProjectFiles } from "@daive/sdk/server"
import {
  Context,
  Effect,
  FileSystem,
  Layer,
  Path,
  PubSub,
  Schedule,
  Semaphore,
  Stream,
} from "effect"

import { writeWhole } from "./writeWhole.ts"

/** Where the project keeps what is made with Daive: in git, for everyone who works on it. */
export const SHARED_FOLDER = "daive"

const versionOf = (content: string) => createHash("sha256").update(content).digest("hex")

/** One word for a file: it never leaves its folder. */
const NAME = /^[A-Za-z0-9][\w.-]*$/

/** The files a project keeps for Daive, and what says that one of them changed. */
export class ProjectFolder extends Context.Service<
  ProjectFolder,
  {
    /** `onChange` runs each time a file of a folder opened here changes. */
    readonly of: (onChange: Effect.Effect<void>) => ProjectFiles["Service"]
  }
>()("@daive/core/ProjectFolder") {
  static readonly layer = (projectFolder: string) =>
    Layer.effect(
      ProjectFolder,
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const root = path.join(projectFolder, SHARED_FOLDER)
        const changed = yield* PubSub.unbounded<string>()
        const writing = yield* Semaphore.make(1)

        // It may come later, with a pull or the first thing I make.
        yield* Effect.callback<never, Error>((resume) => {
          try {
            const watcher = watch(root, { recursive: true }, (_event, file) => {
              // Without a name, anything may have changed.
              PubSub.publishUnsafe(changed, file ?? "")
            })
            // What came with the folder came before the watch.
            PubSub.publishUnsafe(changed, "")
            watcher.on("error", (error) => resume(Effect.fail(error)))
            return Effect.sync(() => watcher.close())
          } catch (error) {
            return resume(Effect.fail(error as Error))
          }
        }).pipe(Effect.retry(Schedule.spaced("2 seconds")), Effect.forkScoped)

        const open = Effect.fnUntraced(function* (
          onChange: Effect.Effect<void>,
          folder: string,
          extension: string,
        ) {
          const fileOf = (name: string) => `${SHARED_FOLDER}/${folder}/${name}${extension}`
          const whole = (name: string) => path.join(projectFolder, fileOf(name))
          const named = (name: string) =>
            NAME.test(name)
              ? Effect.void
              : Effect.fail(Failure.of(`"${name}" is not a name: letters, digits, ".", "_", "-".`))
          /** `null` when there is none: one that cannot be read is there, and must not be lost. */
          const contentOf = (name: string) =>
            fs.readFileString(whole(name)).pipe(
              Effect.catchIf(
                ({ reason }) => reason._tag === "NotFound",
                () => Effect.succeed(null),
              ),
              Effect.mapError(Failure.from),
            )

          yield* Stream.fromPubSub(changed).pipe(
            Stream.filter(
              (file) => file === "" || file === folder || file.startsWith(`${folder}${path.sep}`),
            ),
            // An editor writes a file in several times.
            Stream.debounce("100 millis"),
            Stream.runForEach(() => onChange),
            Effect.forkScoped,
          )

          const files: FileFolder = {
            all: Effect.gen(function* () {
              const entries = yield* Effect.orElseSucceed(
                fs.readDirectory(path.join(root, folder)),
                (): Array<string> => [],
              )
              const names = entries
                .filter((entry) => entry.endsWith(extension))
                .map((entry) => entry.slice(0, -extension.length))
                .filter((name) => NAME.test(name))
                .toSorted((a, b) => a.localeCompare(b))
              const read = yield* Effect.forEach(
                names,
                (name) =>
                  contentOf(name).pipe(
                    Effect.orElseSucceed(() => null),
                    Effect.map((content) => ({ name, file: fileOf(name), content })),
                  ),
                { concurrency: 16 },
              )
              // One may go between the list and its reading.
              return read.flatMap(({ content, ...one }) =>
                content === null ? [] : [{ ...one, content, version: versionOf(content) }],
              )
            }),
            read: Effect.fnUntraced(function* (name) {
              yield* named(name)
              const content = yield* contentOf(name)
              if (content === null) return yield* Failure.of(`There is no ${fileOf(name)}.`)
              return { name, file: fileOf(name), content, version: versionOf(content) }
            }),
            write: Effect.fnUntraced(
              function* (name, content, was) {
                yield* named(name)
                const now = yield* contentOf(name)
                if ((now === null ? null : versionOf(now)) !== was) {
                  return yield* Failure.of(
                    was === null
                      ? `There is already ${fileOf(name)}.`
                      : `${fileOf(name)} changed since it was read: look at it again first.`,
                  )
                }
                if (now === content) return
                yield* fs
                  .makeDirectory(path.join(root, folder), { recursive: true })
                  .pipe(
                    Effect.andThen(writeWhole(fs, whole(name), content)),
                    Effect.mapError(Failure.from),
                  )
                PubSub.publishUnsafe(changed, folder)
              },
              // Two at once would both find the file as they read it.
              (written) => writing.withPermit(written),
            ),
            remove: Effect.fnUntraced(function* (name) {
              yield* named(name)
              yield* Effect.mapError(fs.remove(whole(name)), Failure.from)
              PubSub.publishUnsafe(changed, folder)
            }),
          }
          return files
        })

        return ProjectFolder.of({
          of: (onChange) =>
            ProjectFiles.of({ open: (folder, extension) => open(onChange, folder, extension) }),
        })
      }),
    )
}
