import { Documents } from "@daive/sdk/server"
import { NodeServices } from "@effect/platform-node"
import { assert, describe, it } from "@effect/vitest"
import { Effect, FileSystem, Layer, Path, Schema } from "effect"
import { makeFileDocuments } from "./FileDocuments.ts"

const Visit = Schema.Struct({ at: Schema.Date })

/** Opens the document of a plugin, in a folder that outlives the plugin. */
const openIn = (stateFolder: string, access?: "private") =>
  Documents.use((documents) => documents.open("visits", Schema.Array(Visit), [])).pipe(
    Effect.provide(Layer.effect(Documents, makeFileDocuments(stateFolder, "notes", access))),
  )

describe("the documents of a plugin", () => {
  it.effect("are found again at the next start", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem
      const folder = yield* fs.makeTempDirectoryScoped()
      const first = yield* openIn(folder)
      const visits = [{ at: new Date(0) }]
      yield* first.update(() => visits)
      assert.deepStrictEqual(yield* (yield* openIn(folder)).get, visits)
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  )

  it.effect("are set aside, not erased, when they cannot be read", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const folder = yield* fs.makeTempDirectoryScoped()
      const file = path.join(folder, "notes/visits.json")
      yield* fs.makeDirectory(path.dirname(file), { recursive: true })
      yield* fs.writeFileString(file, "{ torn")
      assert.deepStrictEqual(yield* (yield* openIn(folder)).get, [])
      assert.strictEqual(yield* fs.readFileString(`${file}.unreadable`), "{ torn")
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  )

  it.effect("are for the person alone when they are private", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem
      const folder = yield* fs.makeTempDirectoryScoped()
      const document = yield* openIn(folder, "private")
      yield* document.update((visits) => visits)
      const { mode } = yield* fs.stat(`${folder}/notes/visits.json`)
      assert.strictEqual(mode & 0o777, 0o600)
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  )

  it.effect("keep their value when it cannot be written", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem
      const folder = yield* fs.makeTempDirectoryScoped()
      const document = yield* openIn(folder)
      // A file where its folder should be.
      yield* fs.writeFileString(`${folder}/notes`, "")
      const failure = yield* Effect.flip(document.update(() => [{ at: new Date(0) }]))
      assert.include(failure.message, "could not be written")
      assert.deepStrictEqual(yield* document.get, [])
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  )
})
