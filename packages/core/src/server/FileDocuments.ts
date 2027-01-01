import { Failure } from "@daive/sdk/plugin"
import { Documents } from "@daive/sdk/server"
import { Effect, FileSystem, Layer, Path, Schema, SubscriptionRef } from "effect"

/** Where Daive keeps what it knows of a project: this machine's, so never committed. */
export const STATE_FOLDER = ".daive"

/** The documents of one plugin, under `<project>/.daive/<plugin>`. */
export const fileDocuments = (projectFolder: string, plugin: string) =>
  Layer.effect(
    Documents,
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const stateFolder = path.join(projectFolder, STATE_FOLDER)
      const folder = path.join(stateFolder, plugin)

      /** Whole or not at all: a file is never left half written. */
      const write = (file: string, content: string) =>
        fs
          .writeFileString(`${file}.new`, content)
          .pipe(Effect.andThen(fs.rename(`${file}.new`, file)))

      const makeFolder = Effect.gen(function* () {
        yield* fs.makeDirectory(folder, { recursive: true })
        const ignore = path.join(stateFolder, ".gitignore")
        if (!(yield* fs.exists(ignore))) yield* write(ignore, "*\n")
      })

      const open: Documents["Service"]["open"] = Effect.fn("Documents.open")(
        function* (name, schema, initial) {
          const file = path.join(folder, `${name}.json`)
          const Kept = Schema.fromJsonString(Schema.toCodecJson(schema), { space: 2 })
          const unusable = (verb: string) => (error: { readonly message: string }) =>
            Failure.of(`${file} could not be ${verb}: ${error.message}`)

          const kept = Effect.gen(function* () {
            if (!(yield* fs.exists(file))) return initial
            const content = yield* fs.readFileString(file)
            return yield* Schema.decodeUnknownEffect(Kept)(content).pipe(
              Effect.catch((error) =>
                Effect.logWarning(`${file} cannot be read, it is set aside`, error.message).pipe(
                  Effect.andThen(fs.rename(file, `${file}.unreadable`)),
                  Effect.as(initial),
                ),
              ),
            )
          }).pipe(Effect.mapError(unusable("read")))

          const value = yield* SubscriptionRef.make(yield* kept)
          const save = Effect.fnUntraced(
            function* (next: (typeof schema)["Type"]) {
              yield* makeFolder
              yield* write(file, yield* Schema.encodeEffect(Kept)(next))
              return next
            },
            Effect.mapError(unusable("written")),
          )
          return {
            get: SubscriptionRef.get(value),
            changes: SubscriptionRef.changes(value),
            update: (change) =>
              SubscriptionRef.updateAndGetEffect(value, (current) => save(change(current))),
          }
        },
      )
      return Documents.of({ open })
    }),
  )
