import { randomUUID } from "node:crypto"
import { readValue, type SchemaField, type SchemaFields } from "@daive/sdk/schema"
import { Actions, Changes, Documents, openJsonFiles } from "@daive/sdk/server"
import type { StoreField, StoreValues } from "@daive/sdk/work"
import { Clock, Effect, Result, Schema } from "effect"
import { CUSTOM, CustomEvent, EMIT, type EventType, Happening } from "../../shared/automations.ts"
import { AutomationsMessages } from "../../shared/automationsMessages.ts"
import type { Data } from "../data/makeData.ts"
import type { Stores } from "../work/makeStores.ts"
import type { AutomationHub, Said } from "./AutomationHub.ts"

const words = AutomationsMessages.text

/** A field a condition may be put on; nothing for what holds several. */
const fieldOf = ({ name, label, type }: SchemaField): ReadonlyArray<StoreField> => {
  const field = { name, label: { literal: label ?? name } }
  switch (type.kind) {
    case "text":
    case "markdown":
    case "url":
      return [{ ...field, type: "text" }]
    case "number":
    case "boolean":
    case "date":
      return [{ ...field, type: type.kind }]
    case "choice":
      return [
        {
          ...field,
          type: "choice",
          options: type.options.map((value) => ({ value, label: { literal: value } })),
        },
      ]
    case "list":
      return type.of.kind === "text" || type.of.kind === "choice"
        ? [{ ...field, type: "choice" }]
        : []
    default:
      return []
  }
}

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

/** What an event says, as the fields of its conditions read it. */
const valuesIn = (fields: ReadonlyArray<StoreField>, data: Schema.Json): StoreValues =>
  Object.fromEntries(
    fields.map(({ name, type }) => {
      const value = isRecord(data) && Object.hasOwn(data, name) ? data[name] : null
      if (type === "date") return [name, typeof value === "string" ? Date.parse(value) : null]
      if (Array.isArray(value)) return [name, value.map(String)]
      return [
        name,
        typeof value === "string" || typeof value === "number" || typeof value === "boolean"
          ? value
          : null,
      ]
    }),
  )

/** What happened, what may happen, and the events of my own. */
export const makeEvents = Effect.fn("makeEvents")(function* ({
  hub,
  stores,
  data,
}: {
  readonly hub: AutomationHub["Service"]
  readonly stores: Stores
  readonly data: Data
}) {
  const changes = yield* Changes
  const documents = yield* Documents
  const kept = yield* documents.open("events", Schema.Array(Happening), [])
  const files = yield* openJsonFiles("events", CustomEvent)

  const typeOf = Effect.fnUntraced(function* (
    type: string,
    title: EventType["title"],
    store: string | null,
    fields: SchemaFields,
  ): Effect.fn.Return<EventType> {
    const info = store === null ? null : yield* Effect.orElseSucceed(stores.info(store), () => null)
    return { type, title, store, fields: info?.fields ?? fields.flatMap(fieldOf) }
  })
  const types = Effect.gen(function* () {
    const { found } = yield* files.all
    return [
      ...(yield* Effect.forEach(yield* hub.types, ({ type, kind }) =>
        typeOf(type, kind.title, kind.store ?? null, kind.data ?? []),
      )),
      ...(yield* Effect.forEach(found, ({ id, value }) =>
        typeOf(`${CUSTOM}.${id}`, { literal: value.title }, null, value.data),
      )),
    ]
  })

  const emit = Effect.fnUntraced(function* (name: string, given: Schema.Json) {
    const event = yield* files.find(name)
    const read = readValue(event.data, given, yield* data.named)
    if (Result.isFailure(read)) return yield* read.failure
    const { title = event.title } = read.success
    yield* hub.say({
      type: `${CUSTOM}.${name}`,
      title: typeof title === "string" && title !== "" ? title : event.title,
      href: "/automations/events",
      data: read.success,
    })
  })
  yield* (yield* Actions).provide({
    ...{ name: EMIT, effect: "write", title: words("emitsEvent") },
    help: "Says that a custom event of the project happens, by its name, with the data it describes.",
    input: Schema.Struct({ name: Schema.String, data: Schema.Json }),
    about: ({ name }) => Effect.succeed(words("emits", { name })),
    run: ({ name, data: given }) => emit(name, given),
  })

  return {
    types,
    last: Effect.map(kept.get, (all) => all.map(({ data: _, ...shown }) => shown)),
    custom: Effect.map(files.all, ({ found, problems }) => ({
      custom: found.map(({ id: name, file, version, value }) => ({
        name,
        file,
        version,
        ...value,
      })),
      problems,
    })),
    record: Effect.fnUntraced(function* (said: Said, most: number) {
      const at = yield* Clock.currentTimeMillis
      const event: Happening = { id: randomUUID(), at, ...said }
      yield* kept.update((all) => [event, ...all].slice(0, most))
      yield* changes.publish
      return event
    }),
    /** What the conditions of a hook are put on. */
    valuesOf: Effect.fnUntraced(function* (event: Happening, { store, fields }: EventType) {
      if (store === null || event.item === undefined) return valuesIn(fields, event.data)
      return (yield* stores.find(event.item)).values
    }),
    save: files.put,
    remove: files.remove,
    emit,
  }
})
export type EventsOf = Effect.Success<ReturnType<typeof makeEvents>>
