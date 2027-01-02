import { literal } from "@daive/sdk/i18n"
import { Failure } from "@daive/sdk/plugin"
import { foundIn, quoted, type ReferenceKind, serveReferences } from "@daive/sdk/server"
import { readSpaceView, viewHref } from "@daive/sdk/work"
import { Effect } from "effect"
import { hookHref, type Run, runHref, stateOf } from "../../shared/automations.ts"
import { AutomationsMessages } from "../../shared/automationsMessages.ts"
import { schemaHref } from "../../shared/data.ts"
import { DataMessages } from "../../shared/dataMessages.ts"
import { sessionHref, type ThreadEntry } from "../../shared/sessions.ts"
import { SessionsMessages } from "../../shared/sessionsMessages.ts"
import { spaceHref } from "../../shared/spaces.ts"
import { SpacesMessages } from "../../shared/spacesMessages.ts"
import { workspaceHref } from "../../shared/work.ts"
import { WorkMessages } from "../../shared/workMessages.ts"
import type { EventsOf } from "../automations/makeEvents.ts"
import type { Hooks } from "../automations/makeHooks.ts"
import type { Runs } from "../automations/makeRuns.ts"
import type { Data } from "../data/makeData.ts"
import type { Sessions } from "../sessions/makeSessions.ts"
import { byShort, shortOf } from "../shortOf.ts"
import type { Spaces } from "../spaces/makeSpaces.ts"
import type { Stores } from "../work/makeStores.ts"
import type { Workspaces } from "../work/Workspaces.ts"
import type { MayRead } from "./mayRead.ts"

/** How much of what was said or done is told: the end says where it is at. */
const TOLD = 20_000
/** Cut between two lines: what someone wrote stays behind its mark. */
const ending = (text: string) => {
  if (text.length <= TOLD) return text
  const end = text.slice(-TOLD)
  const line = end.indexOf("\n")
  return `…\n${line === -1 ? quoted(end) : end.slice(line + 1)}`
}

const PLAIN = { detail: null, state: null, icon: null, tint: null } as const
const json = (value: unknown) => JSON.stringify(value, null, 2)

/** As their list says it. */
const LISTENS = { on: "listening", off: "turnedOff", changed: "turnedOffChanged" } as const

interface Parts {
  readonly sessions: Sessions
  readonly runs: Runs
  readonly workspaces: Workspaces
  readonly hooks: Hooks
  readonly events: EventsOf
  readonly data: Data
  readonly spaces: Spaces
  readonly stores: Stores
  readonly mayRead: MayRead
}

/** They are cited by the start of their id, and asked by all of it. */
const wholeId = (all: Effect.Effect<ReadonlyArray<{ readonly id: string }>>) => (id: string) =>
  Effect.flatMap(all, (all) => {
    const found = byShort(all, id)
    return found === undefined
      ? Effect.fail(Failure.of(`Nothing here is called "${id}".`))
      : Effect.succeed(found.id)
  })

/** What belongs to the core and can be pointed at. Secrets are never there. */
const kindsOf = (parts: Parts): ReadonlyArray<ReferenceKind> => {
  const { sessions, runs, workspaces, hooks, events, data, stores } = parts
  return [
    {
      ...{ prefix: "session", name: SessionsMessages.text("session"), icon: "messages-square" },
      idOf: wholeId(sessions.all),
      all: Effect.map(sessions.all, (all) =>
        all
          .filter(({ title }) => title !== "")
          .map(({ id, title, state }) => ({
            ...{ ...PLAIN, id: shortOf(id), whole: id, title, state, href: sessionHref(id) },
          })),
      ),
      read: Effect.fnUntraced(function* (id) {
        const all = (yield* sessions.all).map((one) => ({ id: shortOf(one.id), session: one }))
        const { title, state, folder, branch, ...session } = (yield* foundIn(all, id)).session
        const said = (yield* sessions.said(session.id)).flatMap(saidIn).join("\n\n")
        return [
          json({ id: session.id, title, state, folder, branch }),
          said === "" ? "Nothing was said in it." : ending(said),
        ].join("\n\n")
      }),
    },
    {
      ...{ prefix: "run", name: AutomationsMessages.text("oneRun"), icon: "history" },
      idOf: wholeId(runs.all),
      all: Effect.map(runs.all, (all) =>
        all.map((run) => ({
          ...{ ...PLAIN, id: shortOf(run.id), whole: run.id, state: stateOf(run) },
          href: runHref(run.id),
          title: run.item === null ? run.name : `${run.name}, ${run.item.title}`,
        })),
      ),
      read: Effect.fnUntraced(function* (id) {
        const all = (yield* runs.all).map((one) => ({ id: shortOf(one.id), whole: one.id }))
        return tellRun(yield* runs.find((yield* foundIn(all, id)).whole))
      }),
    },
    {
      ...{ prefix: "workspace", name: AutomationsMessages.text("workspace"), icon: "folder-git-2" },
      all: Effect.map(workspaces.all, (all) =>
        all.map(({ id, name, path }) => ({
          ...{ ...PLAIN, id, title: name, detail: literal(path), href: workspaceHref(id) },
        })),
      ),
      read: (id) =>
        Effect.map(workspaces.find(id), ({ name, path, kind, remote, defaultBranch, rules }) =>
          json({ id, name, path, kind, remote, defaultBranch, rules }),
        ),
    },
    {
      ...{ prefix: "space", name: SpacesMessages.text("space"), icon: "orbit" },
      all: Effect.map(parts.spaces.files, ({ found }) =>
        found.map(({ id, value }) => ({
          ...{ ...PLAIN, id, title: value.name, href: spaceHref(id) },
        })),
      ),
      read: Effect.fnUntraced(function* (id) {
        const { value } = yield* parts.spaces.find(id)
        const { name, subjects, views, pages } = value
        const items = [...(yield* parts.spaces.members.of(value)).values()]
        for (const store of new Set(items.map((one) => one.store))) {
          yield* parts.mayRead(store, "list")
        }
        return [
          json({ id, name, subjects, views, pages: pages.map(({ id, name }) => ({ id, name })) }),
          `It holds ${items.length}:`,
          quoted(items.map((one) => `${one.store} ${one.id}: ${one.title}`).join("\n")),
        ].join("\n")
      }),
    },
    {
      ...{ prefix: "hook", name: AutomationsMessages.text("oneHook"), icon: "webhook" },
      all: Effect.map(hooks.list, ({ hooks: all }) =>
        all.map(({ id, name, listening }) => ({
          ...{ ...PLAIN, id, title: name, href: hookHref(id) },
          detail: AutomationsMessages.text(LISTENS[listening]),
        })),
      ),
      read: Effect.fnUntraced(function* (id) {
        const { digest: _, version: __, ...hook } = yield* foundIn((yield* hooks.list).hooks, id)
        return json(hook)
      }),
    },
    {
      ...{ prefix: "event", name: AutomationsMessages.text("event"), icon: "zap" },
      all: Effect.map(events.types, (all) =>
        all.map(({ type, title }) => ({
          ...{ ...PLAIN, id: type, title: type, detail: title, href: "/automations/events" },
        })),
      ),
      read: Effect.fnUntraced(function* (id) {
        const all = (yield* events.types).map((one) => ({ ...one, id: one.type }))
        const { type, store, fields } = yield* foundIn(all, id)
        return json({ type, store, fields: fields.map(({ name, type }) => ({ name, type })) })
      }),
    },
    {
      ...{ prefix: "variable", name: DataMessages.text("variable"), icon: "variable" },
      all: Effect.map(data.variables, ({ variables }) =>
        variables.map(({ name, help }) => ({
          ...{ ...PLAIN, id: name, title: name, href: "/variables" },
          detail: help === "" ? null : literal(help),
        })),
      ),
      read: Effect.fnUntraced(function* (id) {
        const all = (yield* data.variables).variables.map((one) => ({ ...one, id: one.name }))
        const { name, help, value } = yield* foundIn(all, id)
        return json({ name, help, value })
      }),
    },
    {
      ...{ prefix: "schema", name: DataMessages.text("schema"), icon: "braces" },
      all: Effect.map(data.schemas, ({ schemas }) =>
        schemas.map(({ name }) => ({ ...PLAIN, id: name, title: name, href: schemaHref(name) })),
      ),
      read: Effect.fnUntraced(function* (id) {
        const all = (yield* data.schemas).schemas.map((one) => ({ ...one, id: one.name }))
        const { name, file, fields } = yield* foundIn(all, id)
        return json({ name, file, fields })
      }),
    },
    {
      ...{ prefix: "view", name: WorkMessages.text("view"), icon: "list-filter" },
      all: viewsIn(stores),
      read: Effect.fnUntraced(function* (id) {
        const { store, conditions } = yield* foundIn(yield* stores.views, id)
        yield* parts.mayRead(store, "list")
        const { items, total } = yield* stores.items(store, conditions, VIEWED)
        return [
          json({ id, store, conditions }),
          `It shows ${total}${total > items.length ? `, the first ${items.length} being` : ""}:`,
          quoted(items.map((one) => `${one.id}: ${one.title}`).join("\n")),
        ].join("\n")
      }),
    },
  ]
}

/** How many items of a view are told. */
const VIEWED = 50

const viewsIn = (stores: Stores): ReferenceKind["all"] =>
  Effect.gen(function* () {
    const infos = new Map((yield* stores.all).map((info) => [info.id, info]))
    return (yield* stores.views).flatMap(({ id, store, name }) => {
      const info = infos.get(store)
      // That of a space is cited by its space.
      return info === undefined || readSpaceView(id) !== null
        ? []
        : [
            {
              ...{ ...PLAIN, id, detail: name, icon: info.icon },
              title: id,
              href: viewHref(info, id),
            },
          ]
    })
  })

const saidIn = (entry: ThreadEntry): ReadonlyArray<string> => {
  switch (entry.kind) {
    case "me":
      return [`## The person\n\n${quoted(entry.text)}`]
    case "told":
      return [
        entry.from.type === "daive"
          ? `## From Daive\n\n${quoted(entry.text)}`
          : `## From @${entry.from.type}/${entry.from.id}\n\n${quoted(entry.text)}`,
      ]
    case "claude":
      return [`## Claude\n\n${quoted(entry.text)}`]
    case "tool":
      return [`${entry.tool} ${entry.target} (${entry.status})`]
    default:
      return []
  }
}

const tellRun = (run: Run) => {
  const { id, kind, runnable, name, item, folder, branch, status, inputs, outputs, problem } = run
  const did = run.entries.map((entry) =>
    entry.kind === "text" ? quoted(entry.text) : `${entry.action} (${entry.outcome})`,
  )
  return [
    json({
      ...{ id, kind, runnable, name, item: item?.title ?? null, folder, branch, status },
      ...{ inputs, outputs, problem },
    }),
    ending(did.join("\n")),
  ].join("\n\n")
}

/** Lets people point at what belongs to the core. */
export const coreReferences = (parts: Parts) =>
  Effect.forEach(kindsOf(parts), serveReferences, { discard: true })
