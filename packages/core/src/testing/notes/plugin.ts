import { literal } from "@daive/sdk/i18n"
import { definePlugin, reads, writes } from "@daive/sdk/plugin"
import { defineStore } from "@daive/sdk/work"
import { Schema } from "effect"
import { Rpc, RpcGroup } from "effect/rpc"

/** The notes, by their place. */
export const notesStore = defineStore<{ readonly at: number; readonly note: string }>({
  ...{ id: "notes.notes", prefix: "note", icon: "sticky-note", href: "/notes", place: "isolated" },
  name: literal("Notes"),
  one: literal("Note"),
  fields: [
    { name: "text", label: literal("Text"), type: "text", read: ({ note }) => note },
    {
      ...{ name: "about", label: literal("About"), type: "choice" },
      read: ({ note }) => note.split(":")[0] ?? "",
    },
  ],
  belongs: ["about"],
  item: ({ at, note }) => ({
    ...{ id: String(at), title: note, href: `/notes/${at}`, over: note.endsWith("(done)") },
    ...{ url: `https://notes.test/${at}`, links: note.match(/https:\S+/g) ?? [] },
  }),
  views: [{ id: "notes.all", name: literal("All notes"), conditions: [] }],
})

/** A plugin as small as one can be that has everything: the tests of the core run it. */
export const notes = definePlugin("notes", {
  name: literal("Notes"),
  description: literal("What the tests write down."),
  options: Schema.Struct({ greeting: Schema.String }),
  settings: {
    loud: { kind: "toggle", label: literal("Loud"), initial: false },
    most: { kind: "number", label: literal("At most"), initial: 10, min: 1, max: 50 },
    tags: { kind: "list", label: literal("Tags"), pattern: "^[a-z]+$", initial: [] },
    key: { kind: "secret", label: literal("Key") },
  },
  templates: {
    one: {
      ...{ name: literal("One note"), description: literal("A note."), icon: "sticky-note" },
      when: "To show a note.",
      inputs: { note: { kind: "reference", of: "note", label: literal("Note") } },
    },
  },
  events: { added: { title: literal("A note is written"), store: notesStore.id } },
  rpcs: RpcGroup.make(
    Rpc.make("ListNotes", { success: Schema.Array(Schema.String) }).pipe(reads("The notes.")),
    Rpc.make("AddNote", { payload: { note: Schema.String } }).pipe(writes("Writes a note.", "add")),
  ),
})
