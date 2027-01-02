import { literal } from "@daive/sdk/i18n"
import {
  Actions,
  Changes,
  Documents,
  defineServerPlugin,
  Events,
  serveRuleKind,
  serveRunnables,
  serveStore,
  serveSubjects,
} from "@daive/sdk/server"
import type { Runnable } from "@daive/sdk/work"
import { Effect, Schema } from "effect"
import { notes, notesStore } from "./plugin.ts"

const task = {
  ...{ description: "", icon: null, tint: null, on: [], inputs: [], outputs: [], actions: [] },
  ...{ offered: true, tool: null, href: "/notes", neverAlone: null },
} satisfies Partial<Runnable>

/** What can be started here: one of each that the tests need. */
const TASKS: ReadonlyArray<Runnable> = [
  {
    ...task,
    ...{ id: "answer", name: "Answer", on: [notesStore.id], actions: ["notes.add"], digest: "1" },
    inputs: [{ name: "tone", required: false, type: { kind: "text" } }],
  },
  {
    ...task,
    ...{ id: "count", name: "Count", actions: ["notes.list"], digest: "1" },
    outputs: [{ name: "total", required: true, type: { kind: "number" } }],
    tool: { name: "count_notes", effect: "read" },
  },
  { ...task, id: "greedy", name: "Greedy", digest: "1" },
  { ...task, id: "slow", name: "Slow", actions: ["notes.slow"], digest: "1" },
  { ...task, id: "mine", name: "Mine", digest: "1", neverAlone: literal("It imports “helpers”.") },
]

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
        const at = (yield* kept.get).length - 1
        yield* events.emit("added", {
          ...{ title: note, href: "/notes", data: { note } },
          item: { store: notesStore.id, id: String(at) },
        })
      })

      yield* serveStore(notesStore, {
        items: Effect.map(kept.get, (all) => all.map((note, at) => ({ at, note }))),
        tell: ({ note }) => Effect.succeed(`The note says: ${note}`),
      })
      yield* serveSubjects(notesStore, {
        ...{ id: "notes.about", name: literal("About"), icon: "tag", by: [["about"]] },
        items: Effect.map(kept.get, (all) => all.map((note, at) => ({ at, note }))),
        isOver: ({ note }) => note.endsWith("(done)"),
      })
      yield* serveRuleKind({
        ...{ id: "notes.named", store: notesStore.id, name: literal("Names the workspace") },
        form: {},
        matches: ({ title }, _, workspace) => Effect.succeed(title.includes(`@${workspace.id}`)),
        suggest: ({ title }, workspace) => (title.includes(`@${workspace.id}`) ? {} : null),
      })
      yield* serveRunnables({
        ...{ id: "task", name: literal("Task"), icon: "play" },
        list: Effect.map(kept.get, (all) => ({
          // Another note makes another “Greedy” of it: as a file that someone writes in.
          runnables: TASKS.map((one) =>
            one.id === "greedy" ? { ...one, digest: String(all.length) } : one,
          ),
          problems: [],
        })),
        run: (id, { act, say, claude, folder }) => {
          switch (id) {
            case "answer":
              return claude({ instructions: "Answer.", model: null, tools: ["Bash"], outputs: [] })
            case "count":
              return Effect.gen(function* () {
                const all = yield* act("notes.list", {})
                yield* say(folder)
                return { total: Array.isArray(all) ? all.length : "none" }
              })
            case "greedy":
              return act("notes.add", { note: "x" })
            default:
              return act("notes.slow", {})
          }
        },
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
