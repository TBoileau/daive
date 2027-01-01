import { Changes, Documents, defineServerPlugin } from "@daive/sdk/server"
import { Effect, Schema } from "effect"
import { notes } from "./plugin.ts"

export default defineServerPlugin(notes, ({ greeting }) =>
  notes.rpcs.toLayer(
    Effect.gen(function* () {
      const documents = yield* Documents
      const changes = yield* Changes
      const kept = yield* documents.open("notes", Schema.Array(Schema.String), [greeting])
      return {
        ListNotes: () => kept.get,
        AddNote: ({ note }) =>
          kept.update((all) => [...all, note]).pipe(Effect.orDie, Effect.andThen(changes.publish)),
      }
    }),
  ),
)
