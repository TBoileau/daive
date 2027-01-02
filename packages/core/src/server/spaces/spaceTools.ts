import type { Text } from "@daive/sdk/i18n"
import { DrawnContent, Failure, type TemplateInfo, TemplateValues } from "@daive/sdk/plugin"
import { referencesIn, writtenAs } from "@daive/sdk/work"
import { Effect, Schema } from "effect"
import { DRAWING } from "../../shared/core.ts"
import type { SessionAnswer, SessionRequest } from "../../shared/sessions.ts"
import { sessionHref } from "../../shared/sessions.ts"
import { START_SESSION, Tracking, TrackingLook } from "../../shared/spaces.ts"
import { SpacesMessages } from "../../shared/spacesMessages.ts"
import { describe, type Offered, readInput } from "../automations/AutomationHub.ts"
import type { ToolOffer } from "../claude/actionServer.ts"
import type { Sessions } from "../sessions/makeSessions.ts"
import type { Use } from "../sessions/sessionTools.ts"
import { shortOf } from "../shortOf.ts"
import type { Launcher } from "../work/makeLauncher.ts"
import type { References } from "../work/makeReferences.ts"
import type { Templates } from "../work/makeTemplates.ts"
import {
  type Orchestrators,
  referenceOf,
  requestAs,
  START_PERMISSION,
} from "./makeOrchestrators.ts"
import type { Spaces } from "./makeSpaces.ts"
import { SPACE_TOOLS, type SpaceSide } from "./SpaceSide.ts"

const words = SpacesMessages.text
const reference = Schema.String
const why = Schema.NonEmptyString

const Start = Schema.Struct({
  prompt: Schema.NonEmptyString,
  on: Schema.NullOr(reference),
  workspace: Schema.optionalKey(Schema.NullOr(Schema.String)),
  why,
})
const Answer = Schema.Struct({
  session: reference,
  request: Schema.String,
  say: Schema.Literals(["yes", "no", "answers", "approve"]),
  answers: Schema.optionalKey(Schema.Record(Schema.String, Schema.String)),
  words: Schema.optionalKey(Schema.String),
  why,
})
const HandOver = Schema.Struct({
  session: reference,
  request: Schema.String,
  why,
  context: Schema.optionalKey(Schema.String),
})
const Ask = Schema.Struct({
  title: Schema.NonEmptyString,
  why,
  context: Schema.optionalKey(Schema.String),
  options: Schema.optionalKey(Schema.Array(Schema.NonEmptyString)),
  many: Schema.optionalKey(Schema.Boolean),
  shows: Schema.optionalKey(Schema.Struct({ template: Schema.String, inputs: TemplateValues })),
})
const Catalog = Schema.Struct({ words: Schema.optionalKey(Schema.String) })
const Show = Schema.Struct({
  template: Schema.String,
  inputs: Schema.optionalKey(TemplateValues),
  content: Schema.optionalKey(DrawnContent),
})
const Hide = Schema.Struct({ id: Schema.String })
const Track = Schema.Struct({
  look: Schema.optionalKey(TrackingLook),
  states: Schema.optionalKey(Tracking.fields.states),
  items: Schema.Array(
    Schema.Struct({
      key: Schema.NonEmptyString,
      state: Schema.String,
      reference: Schema.optionalKey(reference),
      title: Schema.optionalKey(Schema.String),
      note: Schema.optionalKey(Schema.String),
    }),
  ),
})
const Decided = Schema.Struct({
  title: Schema.NonEmptyString,
  why,
  about: Schema.optionalKey(reference),
})

/** The steps of work that goes to a pull request, until it says others. */
const STATES: Tracking["states"] = [
  { id: "todo", label: "To do", icon: "circle", tone: "neutral" },
  { id: "doing", label: "In progress", icon: "loader", tone: "working" },
  { id: "review", label: "In review", icon: "git-pull-request", tone: "info" },
  { id: "done", label: "Done", icon: "circle-check", tone: "success" },
]

const tool = (name: string, help: string, input: Schema.Top): ToolOffer => ({
  ...{ id: `${SPACE_TOOLS}${name}`, help, input: describe(input), always: true },
})
const OFFERS: ReadonlyArray<ToolOffer> = [
  tool(
    "look",
    "Says what the space is about, its items, what runs, what waits for an answer, what you track and show, what you may do alone and what you spent.",
    Schema.Struct({}),
  ),
  tool(
    "start",
    "Starts a session of Claude on an item, by its reference, in the workspace of that item. `workspace` is only for what no rule places. Gives its reference.",
    Start,
  ),
  tool(
    "answer",
    "Answers what a session you started asks. `yes` and `no` are for a permission, `approve` for a plan, `answers` for questions: by the text of each, the label of an option or your own words. `words` says what to do instead of what you refuse.",
    Answer,
  ),
  tool(
    "hand_over",
    "Gives the person a request of a session you started. `why` is why it is theirs, in a sentence; `context` is what helps them answer, in Markdown.",
    HandOver,
  ),
  tool(
    "ask",
    "Asks the person a question of your own, shown in full on your page. `options` are the answers you propose; they can always answer in their words. `shows` is a template that helps them answer. It comes back at once: the answer comes to you later.",
    Ask,
  ),
  tool(
    "catalog",
    "The templates you can show on your page, when each is the one to show, and its inputs. `words` keeps those about them.",
    Catalog,
  ),
  tool(
    "show",
    `Shows a template on your page, with its inputs. An input of the kind \`reference\` takes @prefix/id. \`${DRAWING}\` draws \`content\`. Gives its id there.`,
    Show,
  ),
  tool("hide", "Takes a template off your page, by its id there.", Hide),
  tool(
    "track",
    "Says all that you track, in the order it is done: it replaces what was there. `states` are the states they go through, `look` is how it is shown. `reference` gives an item its title and its page.",
    Track,
  ),
  tool("decided", "Writes what you decided without the person, and why.", Decided),
]

/** What lets it start sessions, as I am asked. */
const starting = (about: Text): Offered => ({
  ...{ id: START_PERMISSION, from: words("spaces"), starts: START_SESSION },
  action: {
    ...{ name: "start", title: about, help: "", effect: "write", input: Schema.Unknown },
    about: () => Effect.succeed(about),
    run: () => Effect.fail(Failure.of("It is only a permission.")),
  },
})

const holds = ({ id, when }: TemplateInfo, typed: string) =>
  typed
    .toLowerCase()
    .split(/\s+/)
    .every((word) => `${id} ${when}`.toLowerCase().includes(word))

const SAID = { yes: "allowed", no: "refused", answers: "answered", approve: "approved" } as const

/** What an orchestrator does in its space, and only in it. */
export const spaceTools = ({
  spaces,
  orchestrators,
  sessions,
  launcher,
  references,
  templates,
}: {
  readonly spaces: Spaces
  readonly orchestrators: Orchestrators
  readonly sessions: Sessions
  readonly launcher: Launcher
  readonly references: References
  readonly templates: Templates
}): Pick<SpaceSide, "offers" | "find"> => {
  const read = <A>(name: string, input: Schema.Codec<A, unknown>) =>
    readInput(`${SPACE_TOOLS}${name}`, input)
  const pointedAt = Effect.fnUntraced(function* (text: string) {
    const [found] = referencesIn(text.startsWith("@") ? text : `@${text}`)
    return found ?? (yield* Failure.of(`"${text}" is not a reference: write @prefix/id.`))
  })
  /** What is written of something it points at. */
  const cited = Effect.fnUntraced(function* (text: string) {
    const pointed = yield* pointedAt(text)
    const [found] = yield* references.resolve([pointed])
    return found ?? (yield* Failure.of(`Nothing is called ${writtenAs(pointed)}.`))
  })
  const free = (run: Use["run"]): Use => ({ needs: null, run })

  /** A session of the space, and what it asks. */
  const requestOf = Effect.fnUntraced(function* (space: string, text: string, id: string) {
    const { prefix, id: short } = yield* pointedAt(text)
    const session = (yield* sessions.all).find(
      (one) => prefix === "session" && short !== "" && one.id.startsWith(short),
    )
    if (session === undefined) return yield* Failure.of(`There is no session ${text}.`)
    if (session.space !== space || session.origin !== "me") {
      return yield* Failure.of("You did not start this session: leave it to the person.")
    }
    const request = session.requests.find((one) => one.id === id)
    if (request === undefined) return yield* Failure.of("It does not ask that any more.")
    return { session, request }
  })
  const answerTo = (
    request: SessionRequest,
    { say, answers = {}, words: said = "" }: typeof Answer.Type,
  ): SessionAnswer | null => {
    if (say === "no") return { type: "no", words: said }
    if (request.kind === "permission" && say === "yes") return { type: "yes" }
    // It asks for each change then: what it may accept of these is asked again.
    if (request.kind === "plan" && say === "approve") return { type: "approved", mode: "default" }
    if (request.kind !== "question" || say !== "answers") return null
    return request.questions.every(({ text }) => (answers[text] ?? "").trim() !== "")
      ? { type: "answers", answers }
      : null
  }

  const all: Readonly<
    Record<string, (space: string, given: unknown) => Effect.Effect<Use, Failure>>
  > = {
    look: (space) =>
      Effect.succeed(
        free(
          Effect.gen(function* () {
            const { value } = yield* spaces.find(space)
            const { items, state, ours, waiting } = yield* orchestrators.lookAt(space, value)
            const { critical: _, ...may } = yield* orchestrators.ordersOf(space)
            return {
              ...{ name: value.name, subjects: value.subjects, views: value.views },
              items: [...items.values()].map(({ href: _, ...one }) => one),
              sessions: yield* Effect.forEach(
                ours.talks.filter(({ origin }) => origin === "me"),
                (one) =>
                  Effect.map(
                    Effect.forEach(one.requests, (request) =>
                      Effect.map(orchestrators.mayAccept(space, request), (may) => ({
                        ...requestAs(request),
                        yours: one.space === space && may,
                      })),
                    ),
                    (asks) => ({
                      ...{ session: referenceOf(one), title: one.title, state: one.state },
                      ...{ on: one.item, branch: one.branch, startedByYou: one.space === space },
                      asks,
                    }),
                  ),
              ),
              runs: ours.ran.slice(0, 20).map(({ id, name, status, item }) => ({
                ...{ run: `@run/${shortOf(id)}`, name, status, on: item },
              })),
              waitsForThePerson: waiting.map(({ title, why, at }) => ({ title, why, at })),
              yourQuestions: state.questions.map(({ title, options }) => ({ title, options })),
              tracking: state.tracking,
              shown: state.templates.map(({ id, template, inputs, pinned }) => ({
                ...{ id, template, inputs, pinned },
              })),
              mayDoAlone: may,
              spent: state.spent.used,
            }
          }),
        ),
      ),
    start: Effect.fnUntraced(function* (space, given) {
      const asked = yield* read("start", Start)(given)
      const on = asked.on === null ? null : yield* pointedAt(asked.on)
      const about =
        on === null
          ? words("startsSession")
          : words("startsSessionOn", { item: (yield* cited(asked.on ?? "")).title })
      const item = on === null ? null : yield* references.item(on.prefix, on.id)
      const workspace = asked.workspace ?? null
      yield* launcher.placeFor(item, workspace)
      const { orders } = yield* spaces.stateOf(space)
      const isAlone = orders.starts.includes(START_SESSION)
      return {
        needs: { permission: starting(about), about, cited: "", once: false },
        run: Effect.gen(function* () {
          const id = yield* launcher.startFor({ item, workspace, prompt: asked.prompt })
          const title = (yield* sessions.all).find((one) => one.id === id)?.title || "Claude"
          // What I allowed myself was not decided without me.
          if (isAlone)
            yield* orchestrators.decide(space, {
              ...{ title: `Started a session: ${title}`, reason: asked.why },
              about: { label: title, href: sessionHref(id) },
            })
          return {
            started: referenceOf({ id }),
            next: "You are told when it asks something, and when it stops.",
          }
        }),
      }
    }),
    answer: Effect.fnUntraced(function* (space, given) {
      const asked = yield* read("answer", Answer)(given)
      const { session, request } = yield* requestOf(space, asked.session, asked.request)
      const answer = answerTo(request, asked)
      if (answer === null) {
        return yield* Failure.of(
          request.kind === "question"
            ? "Answer each of its questions, by its text."
            : `It is a ${request.kind}: say ${request.kind === "plan" ? "approve" : "yes"}, or no.`,
        )
      }
      // Refusing takes nothing from me: it says what to do instead, or the session stops.
      if (answer.type !== "no" && !(yield* orchestrators.mayAccept(space, request))) {
        return yield* Failure.of("The person did not let you accept this: hand it over to them.")
      }
      return free(
        Effect.gen(function* () {
          yield* sessions.answer(session.id, request.id, answer)
          const title = session.title || "Claude"
          yield* orchestrators.decide(space, {
            title: `${title}: ${SAID[asked.say]} ${subjectOf(request)}`,
            reason: asked.why,
            about: { label: title, href: sessionHref(session.id) },
          })
        }),
      )
    }),
    hand_over: Effect.fnUntraced(function* (space, given) {
      const asked = yield* read("hand_over", HandOver)(given)
      const { request } = yield* requestOf(space, asked.session, asked.request)
      return free(
        orchestrators.handOver(request.id, { why: asked.why, context: asked.context ?? "" }),
      )
    }),
    ask: Effect.fnUntraced(function* (space, given) {
      const asked = yield* read("ask", Ask)(given)
      const shows =
        asked.shows === undefined
          ? null
          : yield* Effect.map(
              templates.check(asked.shows.template, asked.shows.inputs),
              ({ template, inputs }) => ({ template: template.id, inputs }),
            )
      return free(
        Effect.as(
          orchestrators.ask(space, {
            ...{ title: asked.title, why: asked.why, context: asked.context ?? "", shows },
            ...{ options: [...new Set(asked.options ?? [])], many: asked.many ?? false },
          }),
          "The person is asked. Go on with the rest: the answer comes to you.",
        ),
      )
    }),
    catalog: Effect.fnUntraced(function* (_, given) {
      const { words: typed = "" } = yield* read("catalog", Catalog)(given)
      return free(
        Effect.map(templates.all, (all) =>
          all
            .filter(({ places }) => places.includes("space"))
            .filter((one) => holds(one, typed))
            .map(({ id, when, inputs }) => ({
              ...{ id, when },
              inputs: Object.fromEntries(
                Object.entries(inputs).map(([name, { label: _, help: __, ...input }]) => [
                  name,
                  input,
                ]),
              ),
            })),
        ),
      )
    }),
    show: Effect.fnUntraced(function* (space, given) {
      const asked = yield* read("show", Show)(given)
      const values = {
        ...asked.inputs,
        ...(asked.content === undefined ? {} : { content: asked.content as Schema.Json }),
      }
      const { value } = yield* spaces.find(space)
      const found = (yield* templates.all).find(({ id }) => id === asked.template)
      // What the space says goes without being given.
      const filled =
        found === undefined ? values : (yield* spaces.filled(space, value, found, values)).given
      const { template, inputs } = yield* templates.check(asked.template, { ...filled, ...values })
      if (!template.places.includes("space")) {
        return yield* Failure.of(`"${asked.template}" is not for a space.`)
      }
      return free(
        Effect.gen(function* () {
          const { templates: shown } = yield* spaces.stateOf(space)
          const same = shown.find(
            (one) =>
              one.template === template.id && JSON.stringify(one.inputs) === JSON.stringify(inputs),
          )
          if (same !== undefined) return { shown: same.id }
          const id = crypto.randomUUID().slice(0, 8)
          const one = { id, template: template.id, name: template.name, inputs, pinned: false }
          yield* spaces.edit(space, (state) => ({ ...state, templates: [...state.templates, one] }))
          return { shown: id }
        }),
      )
    }),
    hide: Effect.fnUntraced(function* (space, given) {
      const { id } = yield* read("hide", Hide)(given)
      const found = (yield* spaces.stateOf(space)).templates.find((one) => one.id === id)
      if (found === undefined) return yield* Failure.of(`Nothing on your page is "${id}".`)
      if (found.pinned) return yield* Failure.of("The person pinned it: it stays.")
      return free(
        spaces.edit(space, (state) => ({
          ...state,
          templates: state.templates.filter((one) => one.id !== id),
        })),
      )
    }),
    track: Effect.fnUntraced(function* (space, given) {
      const asked = yield* read("track", Track)(given)
      const { tracking: before } = yield* spaces.stateOf(space)
      const states = asked.states ?? before?.states ?? STATES
      const wrong = asked.items.find(({ state }) => !states.some(({ id }) => id === state))
      if (wrong !== undefined) {
        return yield* Failure.of(
          `"${wrong.state}" is not one of the states: ${states.map(({ id }) => id).join(", ")}.`,
        )
      }
      if (new Set(asked.items.map(({ key }) => key)).size < asked.items.length) {
        return yield* Failure.of("Each thing you track has a key of its own.")
      }
      const items = yield* Effect.forEach(asked.items, ({ key, state, note = "", ...one }) =>
        Effect.map(
          one.reference === undefined ? Effect.succeed(null) : cited(one.reference),
          (found) => ({
            ...{ key, state, note, href: found?.href ?? null },
            title: one.title ?? found?.title ?? key,
          }),
        ),
      )
      return free(
        orchestrators.track(space, { look: asked.look ?? before?.look ?? "list", states, items }),
      )
    }),
    decided: Effect.fnUntraced(function* (space, given) {
      const asked = yield* read("decided", Decided)(given)
      const about = asked.about === undefined ? null : yield* cited(asked.about)
      return free(
        orchestrators.decide(space, {
          ...{ title: asked.title, reason: asked.why },
          about: about === null ? null : { label: about.title, href: about.href },
        }),
      )
    }),
  }
  const tools = new Map(Object.entries(all))
  return {
    offers: OFFERS,
    find: (space, id) => {
      const found = id.startsWith(SPACE_TOOLS) ? tools.get(id.slice(SPACE_TOOLS.length)) : undefined
      return found === undefined ? undefined : (given) => found(space, given)
    },
  }
}

/** What a request is on, as a decision says it in a few words. */
const subjectOf = (request: SessionRequest) =>
  request.kind === "permission"
    ? request.tool
    : request.kind === "plan"
      ? "its plan"
      : `“${request.questions[0]?.text ?? ""}”`
