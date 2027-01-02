import { isLiteral, literal, type Text } from "@daive/sdk/i18n"
import { Failure, type WaitingItem } from "@daive/sdk/plugin"
import { Changes, type Contracts, type HearAnswer, Waiting } from "@daive/sdk/server"
import type { ItemRef } from "@daive/sdk/work"
import { Clock, Effect, PubSub, type Schema, Stream } from "effect"
import { type RunSummary, runHref, stateOf as stateOfRun } from "../../shared/automations.ts"
import type { KeptSession, SessionRequest, Told } from "../../shared/sessions.ts"
import { sessionHref } from "../../shared/sessions.ts"
import {
  ACCEPT_PLANS,
  type Desk,
  type ListedSpace,
  type News,
  ORCHESTRATOR_PAGE,
  type Orders,
  SPACES,
  type Space,
  type SpaceItem,
  type SpaceRunning,
  type SpaceState,
  type SpaceWaiting,
  START_SESSION,
  spaceHref,
  type TrackedPlace,
  type Tracking,
} from "../../shared/spaces.ts"
import { SpacesMessages } from "../../shared/spacesMessages.ts"
import type { AutomationHub, Said } from "../automations/AutomationHub.ts"
import { Caller } from "../automations/Caller.ts"
import type { Runs } from "../automations/makeRuns.ts"
import { runnableAt } from "../automations/runnablesIn.ts"
import { isSameWindow, type KeptQuotas } from "../claude/keptQuotas.ts"
import { keyedLock } from "../keyedLock.ts"
import type { Sessions } from "../sessions/makeSessions.ts"
import { shortOf } from "../shortOf.ts"
import type { WaitingList } from "../WaitingList.ts"
import type { Stores } from "../work/makeStores.ts"
import { keyOf } from "./makeMembers.ts"
import type { Spaces } from "./makeSpaces.ts"
import { makeSpending } from "./makeSpending.ts"
import type { SpaceSide } from "./SpaceSide.ts"
import { CRITICAL, ORCHESTRATOR } from "./spaceInstructions.ts"

const words = SpacesMessages.text

/** What comes at once is told at once. */
const TOGETHER = "300 millis"
/** How much of what a session said, or of what happened, is told. */
const TOLD = 4000
/** How many things are told in one turn, and how many decisions are kept. */
const AT_ONCE = 60
const DECISIONS = 200

const cutTo = (text: string) => (text.length > TOLD ? `${text.slice(0, TOLD)}…` : text)
const plain = (text: Text) => (isLiteral(text) ? text.literal : text.key)
const json = (value: unknown) => value as Schema.Json

/** What is asked of a session, as its orchestrator reads it. */
export const requestAs = (request: SessionRequest) =>
  request.kind === "permission"
    ? {
        ...{ id: request.id, kind: request.kind, tool: request.tool },
        ...{ about: plain(request.about), input: cutTo(request.input), rules: request.always },
      }
    : request.kind === "question"
      ? { id: request.id, kind: request.kind, questions: request.questions }
      : { id: request.id, kind: request.kind, plan: cutTo(request.plan) }

/** What follows each space: its orchestrator, what it is told, and what I said it may do. */
export const makeOrchestrators = Effect.fn("makeOrchestrators")(function* (parts: {
  readonly spaces: Spaces
  readonly sessions: Sessions
  readonly runs: Runs
  readonly stores: Stores
  readonly contracts: Contracts["Service"]
  readonly hub: AutomationHub["Service"]
  readonly waitingList: WaitingList["Service"]
  readonly quotas: KeptQuotas
}) {
  const { spaces, sessions, runs, stores, contracts, hub, waitingList } = parts
  const changes = yield* Changes
  const waiting = yield* Waiting
  const whole = yield* Effect.scope
  /** One is told of one thing after the other. */
  const inTurn = keyedLock()
  const { stateOf, edit, find, members } = spaces

  /** What an orchestrator said of a request it hands over, by the request. */
  const handed = new Map<string, { readonly why: string; readonly context: string }>()
  /**
   * The requests each was told of, by what told it: those it leaves are mine once it read them.
   * `entry` is `null` while it is being said.
   */
  const toAnswer = new Map<string, ReadonlyArray<Batch>>()
  /** What was in each space the last time. */
  const known = new Map<string, ReadonlyMap<string, SpaceItem>>()
  /** What left each space, and when: what made it leave is heard of after. */
  const gone = new Map<string, Map<string, number>>()
  /** A space stops and goes on one at a time. */
  const moving = keyedLock()
  const making = keyedLock()

  const isIn = Effect.fnUntraced(function* (id: string, space: Space, item: ItemRef) {
    const now = yield* members.of(space)
    const at = yield* Clock.currentTimeMillis
    const left = gone.get(id) ?? new Map<string, number>()
    gone.set(id, left)
    for (const key of known.get(id)?.keys() ?? []) if (!now.has(key)) left.set(key, at)
    for (const [key, since] of left) if (at - since > LEFT || now.has(key)) left.delete(key)
    known.set(id, now)
    return now.has(keyOf(item)) || left.has(keyOf(item))
  })
  const active = Effect.gen(function* () {
    const { found } = yield* spaces.files
    const all = yield* Effect.forEach(found, ({ id, value }) =>
      Effect.map(stateOf(id), (state) => ({ id, space: value, state })),
    )
    return all.filter(({ state }) => !state.archived)
  })

  /** The space whose orchestrator started a run, itself or through what it started. */
  const starters = Effect.gen(function* () {
    const byId = <A extends { readonly id: string }>(all: ReadonlyArray<A>) =>
      new Map(all.map((one) => [one.id, one]))
    const [ran, talks] = [byId(yield* runs.all), byId(yield* sessions.all)]
    return ({ by }: Pick<RunSummary, "by">): string | null => {
      let starter = by
      for (let depth = 0; depth < 20 && starter.type === "run"; depth += 1) {
        const above = ran.get(starter.id)
        if (above === undefined) return null
        starter = above.by
      }
      return starter.type === "session" ? (talks.get(starter.id)?.space ?? null) : null
    }
  })

  /** What is of a space: what its orchestrator started, and what works on its items. */
  const oursIn = Effect.fnUntraced(function* (id: string, items: ReadonlyMap<string, SpaceItem>) {
    const isOn = (item: ItemRef | null) => item !== null && items.has(keyOf(item))
    const talks = (yield* sessions.all).filter(
      (one) =>
        one.origin !== "dave" && (one.space === id || (one.origin === "me" && isOn(one.item))),
    )
    const spaceOf = yield* starters
    const ran = (yield* runs.all).filter((run) => isOn(run.item) || spaceOf(run) === id)
    return { talks, ran }
  })

  const waitingIn = Effect.fnUntraced(function* (
    id: string,
    items: ReadonlyMap<string, SpaceItem>,
    { talks, ran }: Effect.Success<ReturnType<typeof oursIn>>,
  ) {
    const { questions } = yield* stateOf(id)
    const own = new Set(questions.map((one) => one.id))
    const ours = new Set([
      ...talks.map((one) => sessionHref(one.id)),
      ...ran.map((run) => runHref(run.id)),
    ])
    const requests = new Set(talks.flatMap((one) => one.requests.map((request) => request.id)))
    const all = (yield* waitingList.all).flatMap(({ plugin, items: shown }) =>
      shown.flatMap((one): ReadonlyArray<SpaceWaiting> => {
        const blocks =
          (plugin === SPACES && own.has(one.id)) || requests.has(one.id) || ours.has(one.href)
        // A question of another space is of that one, whatever it is on.
        const isHere =
          blocks || (plugin !== SPACES && one.item !== undefined && items.has(keyOf(one.item)))
        const said = handed.get(one.id)
        return isHere
          ? [
              {
                ...{ plugin, ...one, blocks, why: said?.why ?? "" },
                ...(said === undefined || said.context === "" ? {} : { context: said.context }),
              },
            ]
          : []
      }),
    )
    // What stops something that works comes first, then what has waited the longest.
    return all.toSorted((a, b) => Number(b.blocks) - Number(a.blocks) || a.at - b.at)
  })

  const showQuestions = Effect.gen(function* () {
    const asked: Array<WaitingItem> = []
    for (const { id, space, state } of yield* active) {
      const href = spaceHref(id, ORCHESTRATOR_PAGE)
      for (const one of state.questions) {
        asked.push({
          ...{ id: one.id, title: one.title, reason: literal(one.why), href, at: one.at },
          from: { name: space.name, href },
          ...(one.context === "" ? {} : { context: one.context }),
          ...(one.shows === null ? {} : { shows: one.shows }),
          asks: [
            {
              ...{ id: "answer", text: literal(""), many: one.many, words: true },
              options: one.options.map((label) => ({ id: label, label: literal(label) })),
            },
          ],
        })
      }
    }
    yield* waiting.show(asked, hearAnswer)
  })

  const say = (space: string, news: Omit<News, "id" | "at">) =>
    Effect.gen(function* () {
      // It may be gone by the time something ends.
      if (yield* Effect.isFailure(find(space))) return
      const at = yield* Clock.currentTimeMillis
      yield* edit(space, (state) => ({
        ...state,
        news: [...state.news, { id: crypto.randomUUID(), at, ...news }],
      }))
      yield* wakeUp(space)
    })
  const wakeUp = (space: string) =>
    Effect.sleep(TOGETHER).pipe(
      Effect.andThen(pump(space)),
      // What is said here is not said in the name of what made it happen.
      Effect.provideService(Caller, null),
      Effect.forkIn(whole),
      Effect.asVoid,
    )

  const hearAnswer: HearAnswer = (question, { answer }) =>
    Effect.gen(function* () {
      for (const { id, state } of yield* active) {
        const asked = state.questions.find((one) => one.id === question)
        if (asked === undefined) continue
        yield* edit(id, (now) => ({
          ...now,
          questions: now.questions.filter((one) => one.id !== question),
        }))
        yield* say(id, {
          ...{ kind: "person", title: "The person answers your question." },
          data: {
            ...{ question: asked.title, picked: [...(answer?.options ?? [])] },
            words: answer?.words ?? "",
          },
        })
        return yield* showQuestions
      }
      return yield* Failure.of("This question was answered already.")
    })

  /** Its conversation: made once, and made again when it was removed. */
  const sessionOf = (id: string) =>
    making(id)(
      Effect.gen(function* () {
        const { value: space } = yield* find(id)
        const { session } = yield* stateOf(id)
        if (session !== null && (yield* sessions.all).some((one) => one.id === session)) {
          return session
        }
        const made = yield* sessions.orchestrate(id, space.name)
        yield* edit(id, (state) => ({ ...state, session: made }))
        return made
      }),
    )

  /** What it read and left without an answer is mine; all of it once it does not work any more. */
  const handBack = Effect.fnUntraced(function* (id: string, session: string, all: boolean) {
    const batches = toAnswer.get(id) ?? []
    const isOver = ({ entry }: Batch) =>
      all
        ? Effect.succeed(true)
        : entry === null
          ? Effect.succeed(false)
          : Effect.map(sessions.isUnread(session, entry), (unread) => !unread)
    const over = yield* Effect.filter(batches, isOver)
    toAnswer.set(
      id,
      (toAnswer.get(id) ?? []).filter((one) => !over.includes(one)),
    )
    yield* sessions.handOver(over.flatMap(({ requests }) => requests))
    if ((toAnswer.get(id) ?? []).length > 0) return
    yield* edit(id, (state) => ({ ...state, told: [] }))
  })

  const isSpent = ({ orders: { limit }, spent }: SpaceState, now: number) =>
    limit !== null && spent.used >= limit && (spent.resetsAt === null || spent.resetsAt > now)

  /** Tells an orchestrator all that came, once it has nothing else to do. */
  const pump = (id: string): Effect.Effect<void> =>
    inTurn(id)(
      Effect.gen(function* () {
        const state = yield* stateOf(id)
        if (state.archived || state.standby !== null || state.news.length === 0) return
        if (isSpent(state, yield* Clock.currentTimeMillis)) {
          return yield* pause(id, words("limitReached", { limit: state.orders.limit ?? 0 }))
        }
        const session = yield* sessionOf(id)
        if (yield* sessions.isWorking(session)) return
        const told = state.news.slice(0, AT_ONCE)
        // Read before it works: what was used until now is not of what it does next.
        yield* Effect.forkIn(spending.settle, whole)
        const batch: Batch = {
          entry: null,
          requests: told.flatMap(({ kind, data }) => {
            const request = kind === "asks" ? requestIn(data) : null
            return request === null ? [] : [request]
          }),
        }
        toAnswer.set(id, [...(toAnswer.get(id) ?? []), batch])
        const ids = new Set(told.map((one) => one.id))
        // Before it is said: it may have read it all by the time this goes on.
        yield* edit(id, (now) => ({
          ...now,
          news: now.news.filter((one) => !ids.has(one.id)),
          told: [...(now.told ?? []), ...told],
        }))
        const putBack = edit(id, (now) => ({
          ...now,
          news: [...told, ...now.news],
          told: (now.told ?? []).filter((one) => !ids.has(one.id)),
        }))
        const entry = yield* sessions
          .tellAll(session, {
            from: { type: "daive", id: "", name: "Daive" },
            ended: null,
            text: JSON.stringify(
              told.map(({ id: _, at, ...news }) => ({ at: new Date(at).toISOString(), ...news })),
            ),
          })
          .pipe(
            Effect.onError(() =>
              Effect.ignore(Effect.andThen(putBack, handBack(id, session, true))),
            ),
          )
        toAnswer.set(
          id,
          (toAnswer.get(id) ?? []).map((one) => (one === batch ? { ...one, entry } : one)),
        )
        // It was quick, or it stopped.
        if (!(yield* sessions.isWorking(session))) yield* handBack(id, session, true)
        // I stopped the space while it was told.
        if ((yield* stateOf(id)).standby !== null) yield* pause(id, null)
      }).pipe(
        Effect.catch(({ reason }) => Effect.ignore(pause(id, reason))),
        Effect.catchCause((cause) => Effect.logWarning("An orchestrator could not be told", cause)),
      ),
    )

  const spending = yield* makeSpending({
    quotas: parts.quotas,
    add: Effect.fnUntraced(
      function* (id: string, used: number, resetsAt: number | null) {
        const before = yield* stateOf(id)
        yield* edit(id, (state) => ({
          ...state,
          spent: {
            used: isSameWindow(state.spent.resetsAt, resetsAt) ? state.spent.used + used : used,
            resetsAt,
          },
        }))
        const now = yield* stateOf(id)
        if (before.standby === null && isSpent(now, yield* Clock.currentTimeMillis)) {
          yield* pause(id, words("limitReached", { limit: now.orders.limit ?? 0 }))
        }
      },
      (adding) => Effect.ignore(adding),
    ),
  })

  /** Stops all that works in a space: mine, its orchestrator's and the orchestrator itself. */
  const pauseNow = Effect.fnUntraced(function* (id: string, reason: Text | null) {
    const { value: space } = yield* find(id)
    const since = yield* Clock.currentTimeMillis
    // First: nothing starts again between the two.
    yield* edit(id, (state) =>
      state.standby === null ? { ...state, standby: { since, reason, sessions: [] } } : state,
    )
    const { talks } = yield* oursIn(id, yield* members.of(space))
    const stopped = yield* sessions.pause(talks.map((one) => one.id))
    yield* edit(id, (state) =>
      state.standby === null
        ? state
        : {
            ...state,
            standby: {
              ...state.standby,
              sessions: [...new Set([...state.standby.sessions, ...stopped])],
            },
          },
    )
  })
  const pause = (id: string, reason: Text | null) => moving(id)(pauseNow(id, reason))
  const resumeNow = Effect.fnUntraced(function* (id: string) {
    yield* find(id)
    const { standby, session } = yield* stateOf(id)
    if (standby === null) return
    const now = yield* Clock.currentTimeMillis
    yield* edit(id, (state) => ({
      ...state,
      standby: null,
      // I go on past the limit: it starts again from here.
      spent: isSpent(state, now) ? { ...state.spent, used: 0 } : state.spent,
    }))
    const all = yield* sessions.all
    for (const one of all) {
      if (one.id === session || !one.open) continue
      // One of its own may have been told something meanwhile, without working then.
      const isOwed = one.space === id && one.waits.length > 0
      if (!standby.sessions.includes(one.id) && !isOwed) continue
      yield* sessions
        .tellAll(one.id, {
          ...{ from: { type: "daive", id: "", name: "Daive" }, ended: null },
          text: "The pause of the space is over. Go on with what you were doing: what you asked and was not answered, ask again.",
        })
        .pipe(
          Effect.provideService(Caller, null),
          Effect.catchCause((cause) => Effect.logWarning("A session could not go on", cause)),
        )
    }
    if (session !== null && standby.sessions.includes(session)) {
      yield* say(id, {
        ...{ kind: "person", title: "The pause is over: go on with what you were doing." },
        data: null,
      })
    }
    for (const one of standby.sessions) {
      for (const said of yield* sessions.takeUnsaid(one)) {
        yield* Effect.ignore(Effect.provideService(sessions.send(one, said), Caller, null))
      }
    }
    yield* wakeUp(id)
  })
  const resume = (id: string) => moving(id)(resumeNow(id))

  const digestOf = Effect.fnUntraced(function* (starts: string) {
    const [kind = "", ...rest] = starts.split("/")
    return yield* Effect.orElseSucceed(
      Effect.map(runnableAt(contracts, kind, rest.join("/")), ({ runnable }) => runnable.digest),
      () => null,
    )
  })
  /** What a mark is of: what starts is a file, which others may write in. */
  const markOf = Effect.fnUntraced(function* (ticked: string) {
    if (ticked === START_SESSION) return null
    if (ticked.includes("/") && !ticked.includes("(")) return yield* digestOf(ticked)
    const offered = yield* Effect.orElseSucceed(hub.action(ticked), () => null)
    return offered?.digest ?? null
  })
  /** What I ticked, without what changed since: it has to be ticked again. */
  const ordersOf = Effect.fnUntraced(function* (id: string): Effect.fn.Return<Orders> {
    const { orders, marks } = yield* stateOf(id)
    const isSame = (ticked: string) =>
      Effect.map(markOf(ticked), (mark) => (marks[ticked] ?? null) === mark)
    return {
      ...orders,
      starts: yield* Effect.filter(orders.starts, isSame),
      accepts: yield* Effect.filter(orders.accepts, isSame),
    }
  })
  const setOrders = Effect.fnUntraced(function* (id: string, orders: Orders) {
    yield* find(id)
    const marks: Record<string, string> = {}
    for (const ticked of [...orders.starts, ...orders.accepts]) {
      const mark = yield* markOf(ticked)
      if (mark !== null) marks[ticked] = mark
    }
    yield* edit(id, (state) => ({ ...state, orders, marks }))
  })

  /** Whether what a session asks is among what its orchestrator may accept. */
  const mayAccept = Effect.fnUntraced(function* (id: string, request: SessionRequest) {
    if (request.kind === "question") return true
    const { starts, accepts } = yield* ordersOf(id)
    if (request.kind === "plan") return accepts.includes(ACCEPT_PLANS)
    const { tool, scope, always } = request
    if (scope === "start") {
      return always.some((one) => starts.includes(one.replace(/^launch\./, "")))
    }
    return (
      accepts.includes(tool) ||
      (scope !== "here" && always.length > 0 && always.every((one) => accepts.includes(one)))
    )
  })

  const decide = (
    id: string,
    {
      title,
      reason,
      about = null,
    }: {
      readonly title: string
      readonly reason: string
      readonly about?: { readonly label: string; readonly href: string } | null
    },
  ) =>
    Effect.gen(function* () {
      const at = yield* Clock.currentTimeMillis
      yield* edit(id, (state) => ({
        ...state,
        decisions: [
          ...state.decisions,
          { id: crypto.randomUUID(), at, title, reason, about, correction: null },
        ].slice(-DECISIONS),
      }))
    })

  const side: Omit<SpaceSide, "offers" | "find"> = {
    instructions: Effect.fnUntraced(
      function* (id: string) {
        const { value: space } = yield* find(id)
        const { orders } = yield* stateOf(id)
        return [
          ORCHESTRATOR,
          `This space is called ${JSON.stringify(space.name)}.`,
          `What the person wants handed over to them, in their words: ${orders.critical.trim() || CRITICAL}`,
        ].join("\n\n")
      },
      Effect.orElseSucceed(() => ORCHESTRATOR),
    ),
    lets: Effect.fnUntraced(function* (id, { id: permission, starts }, cited) {
      const orders = yield* ordersOf(id)
      if (permission === START_PERMISSION) return orders.starts.includes(START_SESSION)
      // What it starts is what I ticked, under whatever name it is asked for.
      if (starts !== undefined) return orders.starts.includes(starts)
      if (permission.startsWith("sessions.")) {
        const short = cited?.replace(/^@session\//, "") ?? ""
        const session = (yield* sessions.all).find((one) => one.id.startsWith(short))
        if (short === "" || session === undefined || cited?.startsWith("@session/") !== true) {
          return false
        }
        if (session.space === id) return true
        // One I started on an item of the space is read, and no more than that.
        if (permission !== "sessions.read" || session.item === null) return false
        const space = yield* Effect.option(find(id))
        return space._tag === "Some" && (yield* isIn(id, space.value.value, session.item))
      }
      return orders.accepts.includes(permission)
    }),
    letAlways: Effect.fnUntraced(function* (id, { id: permission, starts }) {
      const ticked = permission === START_PERMISSION ? START_SESSION : (starts ?? permission)
      const isStart = permission === START_PERMISSION || starts !== undefined
      const orders = yield* ordersOf(id)
      const list = isStart ? "starts" : "accepts"
      yield* setOrders(id, { ...orders, [list]: [...new Set([...orders[list], ticked])] })
    }),
    takes: Effect.fnUntraced(function* ({ origin, space }, request) {
      if (origin !== "me" || space === undefined) return false
      const state = yield* stateOf(space)
      if (state.archived || state.standby !== null) return false
      // Its file may be gone with a pull: nobody would be told that it asks.
      if (yield* Effect.isFailure(find(space))) return false
      return yield* mayAccept(space, request)
    }),
    goesOn: Effect.fnUntraced(function* (id) {
      const { archived, standby } = yield* stateOf(id)
      yield* find(id)
      if (archived) return yield* Failure.of("The space is archived: nothing starts in it.")
      if (standby !== null) {
        return yield* Failure.of("The space was on standby when the person allowed it: ask again.")
      }
    }),
    waits: (id, key, tool) =>
      Effect.orDie(edit(id, (state) => ({ ...state, waits: { ...state.waits, [key]: tool } }))),
    came: Effect.fnUntraced(function* (id, key, { asked, refused, data }) {
      if (yield* Effect.isFailure(find(id))) return
      yield* edit(id, ({ waits = {}, ...state }) => {
        const { [key]: _, ...others } = waits
        return { ...state, waits: others }
      })
      yield* say(id, {
        // What an action gave was written by who knows whom: only my refusal is my word.
        ...(refused
          ? { kind: "person", title: `The person refused ${asked}.` }
          : { kind: "ended", title: `${asked} is over: this is what came of it.` }),
        data,
      })
    }, Effect.orDie),
    isPaused: Effect.fnUntraced(function* (session) {
      // What it started goes no further once it is archived or removed.
      if (session.space !== undefined) {
        const isThere = yield* Effect.isSuccess(find(session.space))
        if (!isThere || (yield* stateOf(session.space)).archived) return true
      }
      for (const { id, space, state } of yield* active) {
        if (state.standby === null) continue
        if (session.space === id) return true
        if (session.item !== null && (yield* members.of(space)).has(keyOf(session.item))) {
          return true
        }
      }
      return false
    }),
    hear: (said) => Effect.orDie(hearSession(said)),
    tell: (id, told) => say(id, newsOf(told)),
    spent: (space, cost) =>
      Effect.andThen(
        spending.charge(space, cost),
        space === null ? Effect.void : Effect.forkIn(spending.settle, whole),
      ).pipe(Effect.asVoid),
  }

  const hearSession = Effect.fnUntraced(function* (said: Parameters<SpaceSide["hear"]>[0]) {
    const { session } = said
    if (session.origin === "dave") return
    if (session.origin === "space") {
      if (said.type !== "ended" || session.space === undefined) return
      const isWorking = yield* sessions.isWorking(session.id)
      yield* handBack(session.space, session.id, said.problem !== null && !isWorking)
      return yield* wakeUp(session.space)
    }
    for (const { id, space, state } of yield* active) {
      const isOwn = session.space === id
      if (!isOwn && (session.item === null || !(yield* isIn(id, space, session.item)))) continue
      if (!isStarted(state)) continue
      const reference = referenceOf(session)
      const on = session.item === null ? null : session.item.title
      if (said.type === "ended") {
        yield* say(id, {
          ...{ kind: "ended", title: `${session.title || "A session"} stopped working.` },
          data: {
            ...{ session: reference, on, yours: isOwn },
            ...{ problem: said.problem, said: cutTo(said.words) },
          },
        })
        continue
      }
      const yours = isOwn && state.standby === null && (yield* mayAccept(id, said.request))
      yield* say(id, {
        ...{ kind: "asks", title: `${session.title || "A session"} asks.` },
        data: json({ session: reference, on, yours, request: requestAs(said.request) }),
      })
    }
  })

  const hearEvent = Effect.fnUntraced(function* ({ type, title, data, item, href }: Said) {
    if (item === undefined) return
    for (const { id, space, state } of yield* active) {
      if (!isStarted(state)) continue
      if (!(yield* isIn(id, space, item))) continue
      const text = JSON.stringify(data)
      yield* say(id, {
        ...{ kind: "event", title: `${type}: ${title}` },
        data: {
          ...{ type, page: href, item: { ...item } },
          data: text.length > TOLD ? cutTo(text) : data,
        },
      })
    }
  })

  const happening = yield* hub.listen
  yield* PubSub.take(happening).pipe(
    Effect.flatMap((said) =>
      hearEvent(said).pipe(
        Effect.catchCause((cause) => Effect.logWarning("A space could not hear an event", cause)),
      ),
    ),
    Effect.forever,
    Effect.forkScoped,
  )

  const activityOf = ({
    state,
    waiting: asked,
    running,
  }: {
    readonly state: SpaceState
    readonly waiting: ReadonlyArray<SpaceWaiting>
    readonly running: ReadonlyArray<SpaceRunning>
  }) =>
    state.standby !== null
      ? ("standby" as const)
      : asked.some(({ blocks }) => blocks)
        ? ("waiting" as const)
        : running.some((one) => one.state === "working")
          ? ("working" as const)
          : ("quiet" as const)

  /** All there is to say of a space at this moment. */
  const lookAt = Effect.fnUntraced(function* (id: string, space: Space, read = members.reader()) {
    const items = yield* members.of(space, read)
    const state = yield* stateOf(id)
    const ours = yield* oursIn(id, items)
    const asked = state.archived ? [] : yield* waitingIn(id, items, ours)
    const running = [
      ...ours.talks.map((one): SpaceRunning => {
        const href = one.origin === "space" ? spaceHref(id, ORCHESTRATOR_PAGE) : sessionHref(one.id)
        return {
          ...{ type: "session", id: one.id, title: one.title || "Claude", href },
          ...{ state: one.state, at: one.lastAt },
        }
      }),
      ...ours.ran.map(
        (run): SpaceRunning => ({
          ...{ type: "run", id: run.id, title: run.name, href: runHref(run.id) },
          ...{ state: stateOfRun(run), at: run.startedAt },
        }),
      ),
    ]
    return { items, state, ours, waiting: asked, running }
  })

  const countIn = Effect.fnUntraced(function* (
    { count }: Space,
    items: ReadonlyMap<string, SpaceItem>,
    asked: number,
    read: ReturnType<typeof members.reader>,
  ) {
    switch (count.type) {
      case "none":
        return null
      case "waiting":
        return { value: asked, of: null }
      case "progress": {
        const all = [...items.values()].filter(({ by, over }) => by === "subject" && over !== null)
        return { value: all.filter(({ over }) => over === true).length, of: all.length }
      }
      case "view": {
        const { store, view } = count
        // Its view may be gone: that is no number, not none of them.
        const isThere = yield* Effect.isSuccess(stores.view(store, view))
        if (!isThere) return null
        const found = yield* read(store, { view })
        return { value: found.filter(({ id }) => items.has(keyOf({ store, id }))).length, of: null }
      }
    }
  })

  const list = Effect.gen(function* () {
    const { found, problems } = yield* spaces.files
    const { subjects } = yield* spaces.subjects
    const isOver = ({ kind, id }: Space["subjects"][number]) =>
      subjects.some((one) => one.kind === kind && one.id === id && one.over)
    const read = members.reader()
    const all = yield* Effect.forEach(found, ({ id, version, value: space }) =>
      Effect.gen(function* () {
        const { items, state, waiting: asked, running } = yield* lookAt(id, space, read)
        return {
          ...{ ...space, id, version, archived: state.archived },
          activity: activityOf({ state, waiting: asked, running }),
          counted: yield* countIn(space, items, asked.length, read),
          ...{ waiting: asked, answers: state.answers },
          over: space.subjects.length > 0 && space.subjects.every(isOver),
          about: yield* members.heldBy(space.subjects),
        } satisfies ListedSpace
      }),
    )
    return { spaces: all, problems }
  })

  // What a space shows is made of what the others have: the pages ask again when that changes.
  const follow = (moved: Stream.Stream<string>) =>
    moved.pipe(
      Stream.filter((one) => one !== SPACES),
      Stream.debounce("150 millis"),
      Stream.runForEach(() => changes.publish),
      Effect.forkScoped,
    )

  /** What a session asks when the file of its space goes is mine to answer. */
  const freeOrphans = Effect.gen(function* () {
    const { found } = yield* spaces.files
    const ids = new Set(found.map(({ id }) => id))
    yield* sessions.handOver(
      (yield* sessions.all)
        .filter(({ space }) => space !== undefined && !ids.has(space))
        .flatMap(({ requests }) => requests.map(({ id }) => id)),
    )
  })

  const stop = Effect.fnUntraced(function* (id: string) {
    const { session } = yield* stateOf(id)
    if (session === null) return
    yield* sessions.dismiss(session, "The space is archived.")
    yield* sessions.pause([session])
    yield* Effect.ignore(sessions.close(session))
  })

  return {
    side,
    follow: (moved: Stream.Stream<string>) =>
      Effect.andThen(
        follow(moved),
        moved.pipe(
          Stream.filter((one) => one === SPACES),
          Stream.debounce("150 millis"),
          Stream.runForEach(() => freeOrphans),
          Effect.forkScoped,
        ),
      ),
    list,
    lookAt,
    ordersOf,
    setOrders,
    mayAccept,
    decide,
    pause,
    resume,
    spaceOfRun: (run: Pick<RunSummary, "by">) => Effect.map(starters, (spaceOf) => spaceOf(run)),
    /** Tells again what was not told when Daive stopped. */
    catchUp: Effect.gen(function* () {
      yield* showQuestions
      for (const { id, space, state } of yield* active) {
        known.set(id, yield* members.of(space))
        const lost = Object.values(state.waits ?? {})
        if (state.told !== undefined || lost.length > 0) {
          yield* edit(id, ({ told = [], waits: _, ...now }) => ({
            ...now,
            news: [...told, ...now.news],
          }))
        }
        if (lost.length > 0) {
          yield* say(id, {
            kind: "ended",
            title:
              "Daive stopped before the person answered what you asked to do: ask again if it is still needed.",
            data: { asked: lost },
          })
        } else if (state.news.length + (state.told?.length ?? 0) > 0) yield* wakeUp(id)
      }
    }),
    desk: Effect.fnUntraced(function* (id: string): Effect.fn.Return<Desk, Failure> {
      const { value: space } = yield* find(id)
      const { state, waiting: asked, running, ours } = yield* lookAt(id, space)
      const now = yield* Clock.currentTimeMillis
      const { resetsAt, used } = state.spent
      return {
        ...{ session: state.session, waiting: asked, queued: state.news.length },
        state: ours.talks.find((one) => one.id === state.session)?.state ?? null,
        standby:
          state.standby === null
            ? null
            : { since: state.standby.since, reason: state.standby.reason },
        running: running
          .filter((one) => one.id !== state.session)
          // What I can stop or answer is never cut.
          .toSorted((a, b) => Number(isAtWork(b)) - Number(isAtWork(a)) || b.at - a.at)
          .slice(0, RUNNING),
        ...{ templates: state.templates, tracking: state.tracking, decisions: state.decisions },
        orders: yield* ordersOf(id),
        spent: resetsAt !== null && resetsAt < now ? 0 : used,
      }
    }),
    /** What I say to an orchestrator, or what Dave does. */
    say: Effect.fnUntraced(function* (id: string, text: string) {
      const state = yield* stateOf(id)
      if (state.archived) return yield* Failure.of("This space is archived.")
      if (state.standby !== null) {
        return yield* new Failure({ reason: words("resumeFirst") })
      }
      yield* sessions.send(yield* sessionOf(id), { text, images: [], page: null })
    }),
    ask: Effect.fnUntraced(function* (
      id: string,
      question: Omit<SpaceState["questions"][number], "id" | "at">,
    ) {
      const at = yield* Clock.currentTimeMillis
      yield* edit(id, (state) => ({
        ...state,
        questions: [...state.questions, { id: crypto.randomUUID(), at, ...question }],
      }))
      yield* showQuestions
    }),
    /** Gives me a request of a session it started, with what it has to say of it. */
    handOver: Effect.fnUntraced(function* (
      request: string,
      said: { readonly why: string; readonly context: string },
    ) {
      handed.set(request, said)
      yield* sessions.handOver([request])
      yield* changes.publish
    }),
    archive: Effect.fnUntraced(function* (id: string) {
      yield* find(id)
      yield* pause(id, null)
      yield* edit(id, (state) => ({ ...state, archived: true }))
      yield* stop(id)
      yield* showQuestions
    }),
    reopen: Effect.fnUntraced(function* (id: string) {
      yield* find(id)
      const since = yield* Clock.currentTimeMillis
      yield* edit(id, (state) => ({
        ...state,
        archived: false,
        standby: state.standby ?? { since, reason: null, sessions: [] },
      }))
      yield* showQuestions
    }),
    remove: Effect.fnUntraced(function* (id: string) {
      yield* pause(id, null)
      yield* stop(id)
      const { session } = yield* stateOf(id)
      yield* spaces.remove(id)
      if (session !== null) yield* Effect.ignore(sessions.remove(session))
      yield* showQuestions
    }),
    moveTracked: Effect.fnUntraced(function* (id: string, places: ReadonlyArray<TrackedPlace>) {
      const { tracking } = yield* stateOf(id)
      if (tracking === null) return yield* Failure.of("This space tracks nothing.")
      const states = new Set(tracking.states.map((one) => one.id))
      const items = places.flatMap(({ key, state }) => {
        const item = tracking.items.find((one) => one.key === key)
        return item === undefined || !states.has(state) ? [] : [{ ...item, state }]
      })
      yield* edit(id, (now) => ({
        ...now,
        tracking: now.tracking === null ? null : { ...now.tracking, items },
      }))
      const left = new Set(items.map(({ key }) => key))
      yield* say(id, {
        ...{ kind: "person", title: "The person changed what you track." },
        data: {
          order: items.map(({ key, title, state }) => ({ key, title, state })),
          removed: tracking.items.flatMap(({ key, title }) => (left.has(key) ? [] : [title])),
        },
      })
    }),
    track: (id: string, tracking: Tracking) => edit(id, (state) => ({ ...state, tracking })),
    correct: Effect.fnUntraced(function* (id: string, decision: string, correction: string) {
      const found = (yield* stateOf(id)).decisions.find((one) => one.id === decision)
      if (found === undefined) return yield* Failure.of("This decision is not kept any more.")
      yield* edit(id, (state) => ({
        ...state,
        decisions: state.decisions.map((one) =>
          one.id === decision ? { ...one, correction } : one,
        ),
      }))
      yield* say(id, {
        ...{ kind: "person", title: "The person corrects what you decided." },
        data: { decision: found.title, reason: found.reason, correction },
      })
    }),
  }
})
export type Orchestrators = Effect.Success<ReturnType<typeof makeOrchestrators>>

interface Batch {
  readonly entry: string | null
  readonly requests: ReadonlyArray<string>
}

/** How long what left a space is still heard of: what made it leave comes a little after. */
const LEFT = 10 * 60_000

/** Someone else made it: nothing of it goes on here until I start it. */
const isStarted = ({ standby }: SpaceState) => standby?.since !== 0

/** It works, or it asks me. */
const isAtWork = ({ state }: SpaceRunning) => state === "working" || state.startsWith("asks")

/** How many of those that ran are shown. */
const RUNNING = 30
/** What its tool that starts a session asks me for. */
export const START_PERMISSION = "spaces.start"

export const referenceOf = ({ id }: Pick<KeptSession, "id">) => `@session/${shortOf(id)}`

const requestIn = (data: Schema.Json): string | null => {
  const { yours, request } = data as {
    readonly yours?: boolean
    readonly request?: { readonly id?: string }
  }
  return yours === true ? (request?.id ?? null) : null
}

/** What is said to an orchestrator, as it is kept until it reads it. */
const newsOf = ({ from, ended, text }: Told): Omit<News, "id" | "at"> =>
  from.type === "run"
    ? {
        ...{ kind: "ended", title: `${from.name} is over: ${ended ?? "done"}.` },
        data: { run: `@run/${from.id}`, ended, gave: text },
      }
    : from.type === "session"
      ? {
          ...{ kind: "event", title: `${from.name} writes to you.` },
          data: { session: `@session/${from.id}`, text },
        }
      : { kind: "event", title: "Daive writes to you.", data: { text } }
