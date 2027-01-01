import type { Text } from "@daive/sdk/i18n"
import {
  DrawnContent,
  Failure,
  inputFor,
  type TemplateInfo,
  type TemplateInput,
  TemplateValues,
} from "@daive/sdk/plugin"
import type { Contracts, RunnableKind } from "@daive/sdk/server"
import { type Reference, type Runnable, referencesIn, writtenAs } from "@daive/sdk/work"
import { Effect, Option, Schema } from "effect"
import { DRAWING } from "../../shared/core.ts"
import type { Shown } from "../../shared/sessions.ts"
import { SessionsMessages } from "../../shared/sessionsMessages.ts"
import { describe, type Offered, readInput } from "../automations/AutomationHub.ts"
import { Caller } from "../automations/Caller.ts"
import type { Runs } from "../automations/makeRuns.ts"
import { startsOf } from "../automations/makeTools.ts"
import { runnableAt, runnablesIn } from "../automations/runnablesIn.ts"
import type { ToolOffer } from "../claude/actionServer.ts"
import { KEPT } from "../claude/hearing.ts"
import { byShort, shortOf } from "../shortOf.ts"
import type { Launcher } from "../work/makeLauncher.ts"
import type { References } from "../work/makeReferences.ts"
import type { Templates } from "../work/makeTemplates.ts"
import type { Sessions } from "./makeSessions.ts"

const words = SessionsMessages.text

/** What a session is about to do with something of Daive. */
export interface Use {
  /** What I must let it do; `null` when it changes nothing. */
  readonly needs: {
    readonly permission: Offered
    readonly about: Text
    /** What I cite to let it do that: `@agent/review`. */
    readonly cited: string
    /** It is good for one time. */
    readonly once: boolean
  } | null
  readonly run: Effect.Effect<unknown, Failure>
}

/** Made once the runs are, which sessions start: written out, for they are known to each other. */
export interface SessionTools {
  readonly offers: ReadonlyArray<ToolOffer>
  readonly find: (id: string) => ((given: unknown) => Effect.Effect<Use, Failure>) | undefined
  /** What a tool of Dave does the same as. */
  readonly sameAs: (id: string) => Offered | null
  /** What a text points at, as it is written, with the mark of what it starts as it is now. */
  readonly cite: (text: string) => Effect.Effect<Map<string, string | undefined>>
  /** What I may always allow, or never, of what sessions do with the rest of Daive. */
  readonly permissions: Effect.Effect<ReadonlyArray<Offered>>
}

const reference = Schema.String
const Find = Schema.Struct({
  prefix: Schema.NullOr(Schema.String),
  words: Schema.optionalKey(Schema.String),
})
const Read = Schema.Struct({ reference })
const Launch = Schema.Struct({
  reference,
  inputs: Schema.optionalKey(Schema.Record(Schema.String, Schema.Json)),
  on: Schema.optionalKey(Schema.NullOr(reference)),
})
const Tell = Schema.Struct({ reference, text: Schema.NonEmptyString })
const Catalog = Schema.Struct({
  words: Schema.optionalKey(Schema.String),
  reference: Schema.optionalKey(reference),
})
const Display = Schema.Struct({
  template: Schema.String,
  inputs: Schema.optionalKey(TemplateValues),
  now: Schema.optionalKey(Schema.String),
})
const Draw = Schema.Struct({
  title: Schema.NonEmptyString,
  content: DrawnContent,
  now: Schema.optionalKey(Schema.String),
})

/** What a permission is about: these are never called by their name. */
const permission = (id: string, title: Text, more: Partial<Offered> = {}): Offered => ({
  ...{ id, from: words("sessions"), ...more },
  action: {
    ...{ name: id, title, help: "", effect: "write", input: Schema.Unknown },
    about: () => Effect.succeed(title),
    run: () => Effect.fail(Failure.of(`"${id}" is only a permission.`)),
  },
})
const TELL = permission("sessions.tell", words("tellPermission"))
const READ = permission("sessions.read", words("readPermission"))
const STOP = permission("sessions.stop", words("stopPermission"))
const startOf = (kind: Pick<RunnableKind, "id">, { id, name, digest }: Runnable) =>
  permission(`launch.${startsOf(kind.id, id)}`, words("starts", { name }), {
    ...{ digest, starts: startsOf(kind.id, id) },
  })

const tool = (name: string, help: string, input: Schema.Top): ToolOffer => ({
  ...{ id: `daive.${name}`, help, input: describe(input), always: true },
})
const OFFERS: ReadonlyArray<ToolOffer> = [
  tool(
    "find",
    "Finds what a reference can point at: the kinds there are with a null prefix, or the things of a kind whose name has the words.",
    Find,
  ),
  tool("read", "Reads all there is to know of what a reference points at: @issue/DAIVE-25.", Read),
  tool(
    "launch",
    "Starts an agent or a script in a run apart, by its reference. Read it first for its inputs. `on` is the reference of the item it works on. It comes back at once: you are told when the run ends, so do not wait for it.",
    Launch,
  ),
  tool("tell", "Writes to another session, by its reference. It sees that it is from you.", Tell),
  tool(
    "templates",
    "The pieces of interface you can show in your answer, when each is the one to show, and its inputs. `words` keeps those about them, `reference` those that show what it points at.",
    Catalog,
  ),
  tool(
    "display",
    "Shows a template of `daive_templates` in your answer: it follows what it shows, and has its buttons. An input of the kind `reference` takes @prefix/id. `now` is what it shows at this moment, in one short sentence: it is read later, when that has changed.",
    Display,
  ),
  tool(
    "draw",
    "Draws plain data in your answer, when no template shows it: a list, a table, a number, a chart, steps, links, a deadline, two or three choices to compare, a form. The choice or the form comes back as a message of the person.",
    Draw,
  ),
  tool("stop", "Stops what another session does, or a run, by its reference.", Read),
]

/** What a session needs for another one, or for a run: citing it is enough, as often as it likes. */
const needsOf = (permission: Offered, about: Text, prefix: string, id: string) => ({
  ...{ permission, about, once: false },
  cited: writtenAs({ prefix, id: shortOf(id) }),
})

/** What Dave does with the sessions in the interface, which is the same by another way. */
const SAME = new Map([
  ["daive.sessions.SendMessage", TELL],
  ["daive.sessions.InterruptSession", STOP],
  ["daive.sessions.CloseSession", STOP],
  ["daive.automations.StopRun", STOP],
])

const pointedAt = (text: string) => {
  const [found] = referencesIn(text.startsWith("@") ? text : `@${text}`)
  return found === undefined
    ? Effect.fail(Failure.of(`"${text}" is not a reference: write @prefix/id.`))
    : Effect.succeed(found)
}

const asRead = ({ href: _, icon: __, tint: ___, ...one }: Reference) => ({
  ...one,
  reference: writtenAs(one),
})

/** What Claude has to know of an input: its words are for the person. */
const asAsked = ({ label: _, help: __, ...input }: TemplateInput) => input

const holds = ({ id, when }: TemplateInfo, words: string) =>
  words
    .toLowerCase()
    .split(/\s+/)
    .every((word) => `${id} ${when}`.toLowerCase().includes(word))

/** What every session does with what it cites, and with what I cite in it. */
export const sessionTools = ({
  contracts,
  references,
  launcher,
  runs,
  sessions,
  templates,
}: {
  readonly contracts: Contracts["Service"]
  readonly references: References
  readonly launcher: Launcher
  readonly runs: Runs
  readonly sessions: Sessions
  readonly templates: Templates
}): SessionTools => {
  const sessionAt = Effect.fnUntraced(function* (id: string) {
    const found = byShort(yield* sessions.all, id)
    return found ?? (yield* Failure.of(`There is no session "${id}".`))
  })
  const notItself = Effect.fnUntraced(function* (id: string) {
    const caller = yield* Caller
    if (caller?.by.type === "session" && caller.by.id === id) {
      return yield* Failure.of("This is the session you are in.")
    }
  })
  const show = Effect.fnUntraced(function* (id: string, given: TemplateValues, now = "") {
    const { template, inputs } = yield* templates.check(id, given)
    if (!template.places.includes("session")) {
      return yield* Failure.of(`"${id}" is not shown in a session.`)
    }
    const shown: Shown = { template: template.id, inputs, now }
    // It is drawn from what the conversation keeps of this, which is cut past that.
    if (JSON.stringify({ shown }).length >= KEPT) {
      return yield* Failure.of("It is too much to show: keep what matters most.")
    }
    return { shown }
  })
  const all: Readonly<Record<string, (given: unknown) => Effect.Effect<Use, Failure>>> = {
    find: Effect.fnUntraced(function* (given) {
      const { prefix, words = "" } = yield* readInput("daive.find", Find)(given)
      return {
        needs: null,
        run:
          prefix === null
            ? references.kinds
            : Effect.map(references.search(prefix, words), (all) => all.map(asRead)),
      }
    }),
    read: Effect.fnUntraced(function* (given) {
      const asked = yield* readInput("daive.read", Read)(given)
      const { prefix, id } = yield* pointedAt(asked.reference)
      const caller = yield* Caller
      const other = prefix === "session" ? yield* sessionAt(id) : null
      return {
        // What I say in a session is for it: another one reads it when I let it.
        needs:
          other === null || (caller?.by.type === "session" && caller.by.id === other.id)
            ? null
            : needsOf(READ, words("readsSession", { title: other.title }), prefix, other.id),
        run: references.read(prefix, id),
      }
    }),
    launch: Effect.fnUntraced(function* (given) {
      const asked = yield* readInput("daive.launch", Launch)(given)
      const { prefix, id } = yield* pointedAt(asked.reference)
      const { kind, runnable } = yield* runnableAt(contracts, prefix, id)
      const on = asked.on == null ? null : yield* pointedAt(asked.on)
      return {
        needs: {
          permission: startOf(kind, runnable),
          about: words("starts", { name: runnable.name }),
          ...{ cited: writtenAs({ prefix, id }), once: true },
        },
        run: Effect.gen(function* () {
          const run = yield* launcher.launchFor({
            ...{ kind: prefix, id, inputs: asked.inputs ?? {}, digest: runnable.digest },
            item: on === null ? null : yield* references.item(on.prefix, on.id),
          })
          return {
            started: writtenAs({ prefix: "run", id: shortOf(run) }),
            next: "You are told when it ends. With nothing else to do, end your turn.",
          }
        }),
      }
    }),
    tell: Effect.fnUntraced(function* (given) {
      const asked = yield* readInput("daive.tell", Tell)(given)
      const { prefix, id: short } = yield* pointedAt(asked.reference)
      if (prefix !== "session") return yield* Failure.of("Only a session can be written to.")
      const { id, title } = yield* sessionAt(short)
      yield* notItself(id)
      return {
        needs: needsOf(TELL, words("tellsSession", { title }), prefix, id),
        run: sessions.send(id, { text: asked.text, images: [], page: null }),
      }
    }),
    templates: Effect.fnUntraced(function* (given) {
      const { words = "", reference: cited } = yield* readInput("daive.templates", Catalog)(given)
      const on = cited === undefined ? null : yield* pointedAt(cited)
      return {
        needs: null,
        run: Effect.map(templates.all, (all) =>
          all
            .filter((one) => one.places.includes("session") && one.id !== DRAWING)
            .filter((one) => holds(one, words))
            .flatMap((one) => {
              const { id, when } = one
              const input = on === null ? null : inputFor(one, on.prefix)
              if (on !== null && input === null) return []
              const inputs = Object.entries(one.inputs).map(
                ([name, asked]) =>
                  [name, name === input && on ? writtenAs(on) : asAsked(asked)] as const,
              )
              return [{ id, when, inputs: Object.fromEntries(inputs) }]
            }),
        ),
      }
    }),
    display: Effect.fnUntraced(function* (given) {
      const { template, inputs = {}, now } = yield* readInput("daive.display", Display)(given)
      return { needs: null, run: show(template, inputs, now) }
    }),
    draw: Effect.fnUntraced(function* (given) {
      const { title, content, now } = yield* readInput("daive.draw", Draw)(given)
      return {
        needs: null,
        run: show(DRAWING, { title, content: content as TemplateValues[string] }, now),
      }
    }),
    stop: Effect.fnUntraced(function* (given) {
      const asked = yield* readInput("daive.stop", Read)(given)
      const { prefix, id: short } = yield* pointedAt(asked.reference)
      if (prefix === "run") {
        const run = yield* runs.find(short)
        const caller = yield* Caller
        const isOwn =
          run.by.type === "session" && caller?.by.type === "session" && run.by.id === caller.by.id
        return {
          needs: isOwn
            ? null
            : needsOf(STOP, words("stopsSession", { title: run.name }), prefix, run.id),
          run: runs.stop(run.id),
        }
      }
      if (prefix !== "session") return yield* Failure.of("Only a session or a run is stopped.")
      const { id, title } = yield* sessionAt(short)
      yield* notItself(id)
      return {
        needs: needsOf(STOP, words("stopsSession", { title }), prefix, id),
        run: sessions.interrupt(id),
      }
    }),
  }
  const uses = new Map(Object.entries(all))
  return {
    offers: OFFERS,
    find: (id: string) =>
      id.startsWith("daive.") ? uses.get(id.slice("daive.".length)) : undefined,
    sameAs: (id) => SAME.get(id) ?? null,
    cite: (text) =>
      Effect.map(
        Effect.forEach(referencesIn(text), ({ prefix, id }) =>
          Effect.map(
            // What does not start is cited all the same.
            Effect.option(runnableAt(contracts, prefix, id)),
            (found) =>
              [
                writtenAs({ prefix, id }),
                Option.isSome(found) ? found.value.runnable.digest : undefined,
              ] as const,
          ),
        ),
        (cited) => new Map(cited),
      ),
    permissions: Effect.map(runnablesIn(contracts), (all) => [
      ...[READ, TELL, STOP],
      ...all.flatMap(({ kind, runnables }) =>
        // What only a person starts is none of what I can allow.
        runnables.filter(({ neverAlone }) => neverAlone === null).map((one) => startOf(kind, one)),
      ),
    ]),
  }
}
