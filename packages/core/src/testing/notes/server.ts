import { literal } from "@daive/sdk/i18n"
import { Actions, Changes, Documents, defineServerPlugin, Events } from "@daive/sdk/server"
import { Effect, Schema } from "effect"
import { notes } from "./plugin.ts"

export default defineServerPlugin(notes, ({ greeting }) =>
  notes.rpcs.toLayer(
    Effect.gen(function* () {
      const documents = yield* Documents
      const changes = yield* Changes
      const actions = yield* Actions
      const events = (yield* Events).of(notes)
      const kept = yield* documents.open("notes", Schema.Array(Schema.String), [greeting])
      const add = Effect.fnUntraced(function* (note: string) {
        yield* kept.update((all) => [...all, note])
        yield* changes.publish
        yield* events.emit("added", { title: note, href: "/notes", data: { note } })
      })

      yield* actions.provide({
        name: "list",
        title: literal("List the notes"),
        help: "Gives every note.",
        effect: "read",
        input: Schema.Struct({}),
        run: () => kept.get,
      })
      yield* actions.provide({
        name: "add",
        title: literal("Write a note"),
        help: "Adds a note.",
        effect: "write",
        input: Schema.Struct({ note: Schema.NonEmptyString }),
        about: ({ note }) => Effect.succeed(literal(`Write “${note}”`)),
        run: ({ note }) => add(note),
      })
      yield* actions.provide({
        name: "slow",
        title: literal("Never end"),
        help: "Never ends.",
        effect: "read",
        input: Schema.Struct({}),
        run: () => Effect.never,
      })
      return {
        ListNotes: () => kept.get,
        AddNote: ({ note }) => Effect.orDie(add(note)),
      }
    }),
  ),
)
