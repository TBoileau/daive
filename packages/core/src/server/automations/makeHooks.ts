import { createHash } from "node:crypto"
import type { Text } from "@daive/sdk/i18n"
import { Failure, type ValuesOf } from "@daive/sdk/plugin"
import { readValue } from "@daive/sdk/schema"
import { Changes, type Contracts, Documents, openJsonFiles } from "@daive/sdk/server"
import { matches, type Runnable } from "@daive/sdk/work"
import { Clock, Effect, Result, Schema, Stream } from "effect"
import {
  type automations,
  type EventType,
  type Happening,
  Hook,
  type ListedHook,
  needsWorkspace,
} from "../../shared/automations.ts"
import { AutomationsMessages } from "../../shared/automationsMessages.ts"
import type { Data } from "../data/makeData.ts"
import type { Stores } from "../work/makeStores.ts"
import type { Workspaces } from "../work/Workspaces.ts"
import type { AutomationHub } from "./AutomationHub.ts"
import { filled } from "./filled.ts"
import type { EventsOf } from "./makeEvents.ts"
import type { Runs } from "./makeRuns.ts"
import { runnablesIn } from "./runnablesIn.ts"

const HOUR = 60 * 60 * 1000
const words = AutomationsMessages.text

/** What listens to an event and starts something: I turn each one on, on this computer. */
export const makeHooks = Effect.fn("makeHooks")(function* (parts: {
  readonly hub: AutomationHub["Service"]
  readonly contracts: Contracts["Service"]
  readonly events: EventsOf
  readonly runs: Runs
  readonly stores: Stores
  readonly data: Data
  readonly workspaces: Workspaces
  readonly settings: Effect.Effect<ValuesOf<typeof automations.settings>>
}) {
  const { hub, contracts, events, runs, stores, data, workspaces, settings } = parts
  const changes = yield* Changes
  const documents = yield* Documents
  const scope = yield* Effect.scope
  const files = yield* openJsonFiles("hooks", Hook)
  /** The digest of each one I turned on, when I did. */
  const turnedOn = yield* documents.open(
    "hooks-on",
    Schema.Record(Schema.String, Schema.String),
    {},
  )

  const problemOf = (
    { event, start, workspace, place }: Hook,
    found: {
      readonly types: ReadonlyArray<EventType>
      readonly workspaces: ReadonlyArray<{ readonly id: string }>
    },
    runnable: Runnable | undefined,
  ): Text | null => {
    const type = found.types.find((one) => one.type === event)
    if (type === undefined) {
      return words("noSuchEvent", { type: event })
    }
    if (runnable === undefined) return words("noSuchRunnable", { kind: start.kind, id: start.id })
    if (type.store !== null && runnable.on.length > 0 && !runnable.on.includes(type.store)) {
      return words("worksNotOn", { item: event })
    }
    if (runnable.neverAlone !== null) return runnable.neverAlone
    if (workspace !== null && !found.workspaces.some(({ id }) => id === workspace)) {
      return words("noSuchWorkspace", { id: workspace })
    }
    if (needsWorkspace({ place, workspace }, type.store)) return words("needsWorkspace")
    const missing = runnable.inputs.find(
      ({ name, required }) => required && !Object.hasOwn(start.inputs, name),
    )
    return missing === undefined
      ? null
      : words("missingInput", { name: missing.label ?? missing.name })
  }

  /** Those `wanted`: what they point at is the long part, read only when there is one. */
  const read = Effect.fnUntraced(function* (
    wanted: (id: string, hook: Hook) => boolean = () => true,
  ) {
    const { found: written, problems } = yield* files.all
    const found = written.filter(({ id, value }) => wanted(id, value))
    if (found.length === 0) return { hooks: [], problems }
    const [digests, kinds, types, all] = yield* Effect.all([
      turnedOn.get,
      runnablesIn(contracts),
      events.types,
      workspaces.all,
    ])
    const hooks = found.map(({ id, file, content, version, value: hook }) => {
      const kind = kinds.find((one) => one.kind.id === hook.start.kind)
      const runnable = kind?.runnables.find((one) => one.id === hook.start.id)
      const digest = createHash("sha256")
        .update(`${content}\0${runnable?.digest ?? ""}`)
        .digest("hex")
      const problem = problemOf(hook, { types, workspaces: all }, runnable)
      const known = digests[id]
      const listening: ListedHook["listening"] =
        known === undefined ? "off" : known === digest && problem === null ? "on" : "changed"
      return {
        listed: { ...hook, id, file, version, digest, listening, problem },
        kind: kind?.kind,
        runnable,
        type: types.find((one) => one.type === hook.event),
      }
    })
    return { hooks, problems }
  })

  const find = Effect.fnUntraced(function* (id: string) {
    const hook = (yield* read()).hooks.find(({ listed }) => listed.id === id)
    return hook?.listed ?? (yield* Failure.of("This project has no such hook any more."))
  })
  const turnOff = (id: string) =>
    turnedOn.update(({ [id]: _, ...others }) => others).pipe(Effect.andThen(changes.publish))

  /** Where it runs: the workspace it names, or the one whose rules take the item. */
  const station = Effect.fnUntraced(function* (hook: ListedHook, item: Happening["item"]) {
    const found = item === undefined ? null : yield* stores.find(item)
    const wanted =
      hook.place ?? (item === undefined ? "folder" : (yield* stores.info(item.store)).place)
    const workspace =
      hook.workspace !== null
        ? yield* workspaces.find(hook.workspace)
        : found === null
          ? null
          : ((yield* workspaces.of(found))?.workspace ?? null)
    if (workspace === null && found !== null && wanted !== "none") {
      return yield* new Failure({ reason: words("noWorkspace", { item: found.title }) })
    }
    if (workspace === null && hook.place !== null && hook.place !== "none") {
      return yield* new Failure({ reason: words("needsWorkspace") })
    }
    return yield* workspaces.enter(workspace, wanted, { name: hook.name, item: found })
  })

  /** When each one started, in the last hour. */
  const starts = new Map<string, ReadonlyArray<number>>()
  const startOn = Effect.fnUntraced(function* (event: Happening) {
    const on = yield* turnedOn.get
    const { hooks } = yield* read((id, hook) => Object.hasOwn(on, id) && hook.event === event.type)
    if (hooks.length === 0) return
    const named = yield* data.named
    for (const { listed: hook, kind, runnable, type } of hooks) {
      if (hook.listening !== "on") continue
      if (kind === undefined || runnable === undefined || type === undefined) continue
      const now = yield* Clock.currentTimeMillis
      const values = yield* events.valuesOf(event, type)
      if (!matches(type.fields, hook.conditions, values, now)) continue
      const { data: about, title, href, at } = event
      const inputs = readValue(
        runnable.inputs,
        filled(hook.start.inputs, { type: event.type, title, href, at, data: about }),
        named,
      )
      const asked = {
        ...{ kind, runnable, event },
        by: { type: "hook", id: hook.id, name: hook.name } as const,
        item:
          event.item === undefined
            ? null
            : yield* Effect.orElseSucceed(stores.find(event.item), () => null),
        inputs: Result.isSuccess(inputs) ? inputs.success : {},
      }
      const { startsAnHour } = yield* settings
      const recent = (starts.get(hook.id) ?? []).filter((then) => then > now - HOUR)
      if (recent.length >= startsAnHour) {
        starts.delete(hook.id)
        // Why comes first: it is never off without a reason to read.
        yield* runs.refuse(asked, words("tooMany", { most: startsAnHour }))
        yield* turnOff(hook.id)
        continue
      }
      starts.set(hook.id, [...recent, now])
      if (Result.isFailure(inputs)) {
        yield* runs.refuse(asked, inputs.failure.reason)
        continue
      }
      yield* station(hook, event.item).pipe(
        Effect.matchEffect({
          onSuccess: (place) => Effect.asVoid(runs.start({ ...asked, at: place })),
          onFailure: ({ reason }) => runs.refuse(asked, reason),
        }),
        Effect.catchCause((cause) => Effect.logError(`${hook.name} did not start`, cause)),
        // A branch may be long to fetch: what happens meanwhile is heard.
        Effect.forkIn(scope),
      )
    }
  })

  yield* Stream.fromSubscription(yield* hub.listen).pipe(
    Stream.runForEach((said) =>
      Effect.gen(function* () {
        const { eventsKept } = yield* settings
        yield* startOn(yield* events.record(said, eventsKept))
      }).pipe(
        Effect.catchCause((cause) => Effect.logError(`Nothing started on ${said.type}`, cause)),
      ),
    ),
    Effect.forkScoped,
  )

  return {
    list: Effect.map(read(), ({ hooks, problems }) => ({
      hooks: hooks.map(({ listed }) => listed),
      problems,
    })),
    save: (id: string | null, was: string | null, hook: Hook) =>
      files.save(id, was, hook.name, hook),
    remove: (id: string) => Effect.andThen(files.remove(id), turnOff(id)),
    turnOn: Effect.fnUntraced(function* (id: string, digest: string) {
      const hook = yield* find(id)
      if (hook.digest !== digest) {
        return yield* Failure.of("It just changed: read it again first.")
      }
      if (hook.problem !== null) return yield* new Failure({ reason: hook.problem })
      yield* turnedOn.update((all) => ({ ...all, [id]: digest }))
      yield* changes.publish
    }),
    turnOff,
  }
})
export type Hooks = Effect.Success<ReturnType<typeof makeHooks>>
