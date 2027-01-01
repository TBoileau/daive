import { mkdir, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { NodeServices } from "@effect/platform-node"
import { assert, describe, it } from "@effect/vitest"
import { Deferred, Effect, FileSystem, Layer } from "effect"
import { ProjectFolder } from "./ProjectFolder.ts"

const inProject = <A, E>(
  use: (folder: string) => Effect.Effect<A, E, ProjectFolder | import("effect").Scope.Scope>,
) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem
    const folder = yield* fs.makeTempDirectoryScoped()
    const services = yield* Layer.build(ProjectFolder.layer(folder))
    return yield* Effect.provide(use(folder), services)
  }).pipe(Effect.provide(NodeServices.layer))

describe("the files of a project", () => {
  it.live("are written only over what was read", () =>
    inProject(
      Effect.fnUntraced(function* () {
        const notes = yield* (yield* ProjectFolder).of(Effect.void).open("notes", ".md")
        assert.isEmpty(yield* notes.all)
        yield* notes.write("b", "one", null)
        yield* notes.write("a", "two", null)
        const all = yield* notes.all
        assert.deepStrictEqual(
          all.map(({ version: _, ...file }) => file),
          [
            { name: "a", file: "daive/notes/a.md", content: "two" },
            { name: "b", file: "daive/notes/b.md", content: "one" },
          ],
        )
        assert.include((yield* Effect.flip(notes.write("a", "x", null))).message, "already")
        assert.include((yield* Effect.flip(notes.write("a", "x", "old"))).message, "changed")
        yield* notes.write("a", "three", all[0]?.version ?? null)
        assert.strictEqual((yield* notes.read("a")).content, "three")
        yield* notes.remove("a")
        assert.include((yield* Effect.flip(notes.read("a"))).message, "no daive/notes/a.md")
        for (const name of ["../a", "..", "a/b", ""]) {
          assert.include((yield* Effect.flip(notes.write(name, "x", null))).message, "not a name")
        }
      }),
    ),
  )

  it.live("say when someone else writes one, in a folder that came later", () =>
    inProject(
      Effect.fnUntraced(function* (folder) {
        const told = yield* Deferred.make<void>()
        yield* (yield* ProjectFolder)
          .of(Effect.asVoid(Deferred.succeed(told, undefined)))
          .open("notes", ".md")
        yield* Effect.promise(() => mkdir(join(folder, "daive/notes"), { recursive: true }))
        const writes = Effect.promise(() =>
          writeFile(join(folder, "daive/notes/a.md"), `${Math.random()}`),
        )
        yield* writes.pipe(
          Effect.andThen(Effect.sleep("200 millis")),
          Effect.forever,
          Effect.forkScoped,
        )
        yield* Deferred.await(told)
      }),
    ),
  )
})
