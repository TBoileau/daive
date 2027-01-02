import { randomUUID } from "node:crypto"
import { literal, type Text } from "@daive/sdk/i18n"
import { Failure, type ValuesOf, type WaitingItem } from "@daive/sdk/plugin"
import { Changes, Documents, Waiting, type WorkItem } from "@daive/sdk/server"
import type { WorkState, Workspace } from "@daive/sdk/work"
import { Cause, Clock, Context, Deferred, Effect, Exit, Fiber, Schema, Scope, Stream } from "effect"
import type { Permission } from "../../shared/permission.ts"
import type { QuotaWindow } from "../../shared/quotas.ts"
import {
  followedBy,
  KeptSession,
  type Session,
  type SessionAnswer,
  type SessionImage,
  type SessionMode,
  type SessionNews,
  type SessionRequest,
  sessionHref,
  type sessions,
  type ThreadEntry,
  type Told,
} from "../../shared/sessions.ts"
import { SessionsMessages } from "../../shared/sessionsMessages.ts"
import { ORCHESTRATOR_PAGE, spaceHref } from "../../shared/spaces.ts"
import { READING } from "../../shared/toolRules.ts"
import {
  type AutomationHub,
  type Offered,
  offerOf,
  readInput,
} from "../automations/AutomationHub.ts"
import { Caller, type CallerOf, type Station } from "../automations/Caller.ts"
import type { Permissions } from "../automations/makePermissions.ts"
import type { ClaudeCode, Heard, Talk, TalkRequest, Words } from "../claude/ClaudeCode.ts"
import { isSameWindow, type KeptQuotas } from "../claude/keptQuotas.ts"
import { toldAs } from "../claude/tagged.ts"
import { keyedLock } from "../keyedLock.ts"
import { shortOf } from "../shortOf.ts"
import type { SpaceSide } from "../spaces/SpaceSide.ts"
import type { Stores } from "../work/makeStores.ts"
import type { Workspaces } from "../work/Workspaces.ts"
import { DAVE, SESSION } from "./daveInstructions.ts"
import type { DaveTools } from "./daveTools.ts"
import { pathsIn } from "./pathsIn.ts"
import type { SessionTools } from "./sessionTools.ts"
import { Thread } from "./Thread.ts"

const words = SessionsMessages.text

/** How long a title made from the first words is. */
const TITLE = 70

/** All that an orchestrator has of Claude Code: it reads, and never edits. */
const ORCHESTRATOR_TOOLS: ReadonlyArray<string> = [...READING, "ToolSearch"]

/** How long the 5-hour limit is read for: it is only a guard. */
const QUOTA_WAIT = "20 seconds"

/** What a session did since my last message. */
interface Alone {
  /** How many times it went on. */
  times: number
  /** The 5-hour limit as it was then. */
  since: QuotaWindow | null
}

/** What is done as soon as I am asked something: what asks may not wait for my answer. */
const OnAsk = Context.Reference<Effect.Effect<void>>("@daive/core/OnAsk", {
  defaultValue: () => Effect.void,
})

/** What shows in an answer: an orchestrator has a page instead. */
const SHOWN_IN_ANSWERS: ReadonlySet<string> = new Set([
  "daive.display",
  "daive.draw",
  "daive.templates",
])

/** A session whose process runs. */
interface Live {
  readonly talk: Talk
  readonly scope: Scope.Closeable
  working: boolean
  idleSince: number
  /** What it left in the background, which would stop with it. */
  background: number
  /** Nothing was said to it: it does not know yet what it is about. */
  isNew: boolean
  /** What others than me said, until it is read. */
  unread: ReadonlyArray<Unread>
  /** What I said while it worked, until it is read. */
  mine: ReadonlyArray<Mine>
}

interface Mine {
  readonly id: string
  readonly said: Said
  readonly turns: number
}

/** What I say in a session. */
interface Said {
  readonly text: string
  readonly images: ReadonlyArray<SessionImage>
  readonly page: { readonly href: string; readonly title: string } | null
  readonly drawn?: boolean
}

interface Unread {
  readonly id: string
  readonly told: Told
  /** The run it is the end of. */
  readonly run: string | null
  /** In how many turns it is read at the latest: one that works ends its own first. */
  readonly turns: number
}

type PermissionScope = Extract<SessionRequest, { readonly kind: "permission" }>["scope"]

interface Question {
  readonly session: string
  readonly request: SessionRequest
  readonly answer: Deferred.Deferred<SessionAnswer>
  readonly always: Effect.Effect<void>
  /** The orchestrator that started the session answers it first: nobody else is asked yet. */
  withSpace: boolean
}

const titleFrom = (text: string) => {
  const line = text.trim().split("\n")[0] ?? ""
  return line.length > TITLE ? `${line.slice(0, TITLE).trimEnd()}…` : line
}

const aboutOf = (request: SessionRequest): Text =>
  request.kind === "permission"
    ? request.about
    : request.kind === "question"
      ? literal(request.questions[0]?.text ?? "")
      : words("planReady")

/** Why a turn that nothing ended is over. */
const CUT = literal("It stopped before the end of its turn.")

const ASKS = {
  permission: "asksPermission",
  question: "asksQuestion",
  plan: "asksPlan",
} as const satisfies Record<SessionRequest["kind"], WorkState>

/** What a request would change, as the action it does the same as says it: it names what it is on. */
const aboutSame = (same: Offered | null, given: unknown, otherwise: Text) =>
  same === null || same.action.effect === "read"
    ? Effect.succeed(otherwise)
    : readInput(
        same.id,
        same.action.input,
      )(given).pipe(
        Effect.flatMap(same.action.about),
        // They are not always asked with the same.
        Effect.orElseSucceed(() => otherwise),
      )

/** The conversations with Claude: each one sleeps and wakes up, and Dave is one of them. */
export const makeSessions = Effect.fn("makeSessions")(function* (parts: {
  readonly projectFolder: string
  readonly claude: ClaudeCode["Service"]
  readonly hub: AutomationHub["Service"]
  readonly permissions: Permissions
  readonly stores: Stores
  readonly workspaces: Workspaces
  readonly readOutside: Effect.Effect<Permission>
  readonly quotas: KeptQuotas
  /** What each does with the rest of Daive. */
  readonly tools: Effect.Effect<SessionTools>
  /** Whether a run works there. */
  readonly worksIn: (folder: string) => Effect.Effect<boolean>
  /** Keeps the names of what a text points at. */
  readonly remember: (text: string) => Effect.Effect<void>
  /** What Dave has besides the others. */
  readonly daveTools: Effect.Effect<DaveTools>
  /** What the orchestrators have, and what they hear. */
  readonly spaces: Effect.Effect<SpaceSide>
  readonly settings: Effect.Effect<ValuesOf<typeof sessions.settings>>
}) {
  const { claude, hub, permissions, stores, workspaces, settings } = parts
  const changes = yield* Changes
  const waiting = yield* Waiting
  const documents = yield* Documents
  const kept = yield* documents.open("sessions", Schema.Array(KeptSession), [])
  const whole = yield* Effect.scope
  /** One wakes up once, however many things are said to it. */
  const inTurn = keyedLock()
  /** What others than me say in one comes one by one: each counts for the next. */
  const inLine = keyedLock()
  /** What I always allow of Dave, in each conversation alone. */
  const allowed = new Map<string, Set<string>>()
  /**
   * What my last message in each points at: it may be started or written to without asking, as it
   * was when I sent it.
   */
  const cited = new Map<string, Map<string, string | undefined>>()
  const alone = new Map<string, Alone>()
  /** What I said and was not read before a pause: it is said again after. */
  const unsaid = new Map<string, ReadonlyArray<Said>>()
  /** What I refused, apart from what failed by itself. */
  const refused = new WeakSet<object>()
  /** Those I stopped: they go on once I say something. */
  const held = new Set<string>()
  const live = new Map<string, Live>()
  /** The processes that ended, some before they were said to run. */
  const gone = new WeakSet<Scope.Scope>()
  const threads = new Map<string, Thread>()
  const questions = new Map<string, Question>()

  const put = (id: string, entry: ThreadEntry) =>
    Effect.suspend(() => threads.get(id)?.put(entry) ?? Effect.void)
  const tell = (id: string, news: SessionNews) =>
    Effect.suspend(() => threads.get(id)?.tell(news) ?? Effect.void)
  const requestsOf = (id: string) =>
    [...questions.values()].filter(({ session }) => session === id).map(({ request }) => request)
  const stateOf = ({ id, begun }: KeptSession): WorkState => {
    const [asked] = [...questions.values()].filter((one) => one.session === id && !one.withSpace)
    if (asked !== undefined) return ASKS[asked.request.kind]
    const running = live.get(id)
    if (running?.working === true) return "working"
    return running !== undefined && begun ? "idle" : begun ? "asleep" : "new"
  }
  const shown = ({ awaits: _, unheard = [], held: why, ...one }: KeptSession): Session => ({
    ...one,
    waits: [
      ...unheard.map(({ from }) => words("endedMeanwhile", { name: from.name })),
      ...(why === undefined ? [] : [why]),
    ],
    state: stateOf(one),
    requests: requestsOf(one.id),
  })

  const find = Effect.fnUntraced(function* (id: string) {
    const found = (yield* kept.get).find((one) => one.id === id)
    return found ?? (yield* Failure.of("This session is not kept any more."))
  })
  /** Tells the pages that show it, then those that list it. */
  const publish = Effect.fnUntraced(function* (id: string) {
    const found = (yield* kept.get).find((one) => one.id === id)
    if (found !== undefined) {
      yield* tell(id, { type: "session", session: shown(found) })
    }
    yield* changes.publish
  })
  const edit = (id: string, change: (one: KeptSession) => KeptSession) =>
    kept
      .update((all) => all.map((one) => (one.id === id ? change(one) : one)))
      .pipe(Effect.andThen(publish(id)))
  const showWaiting = Effect.gen(function* () {
    const all = yield* kept.get
    yield* waiting.show(
      [...questions.values()].flatMap(
        ({ session, request, withSpace }): ReadonlyArray<WaitingItem> => {
          if (withSpace) return []
          const found = all.find(({ id }) => id === session)
          const name = found?.title || "Claude"
          const followed = found === undefined ? null : followedBy(found)
          const href =
            followed === null ? sessionHref(session) : spaceHref(followed, ORCHESTRATOR_PAGE)
          return [
            {
              ...{ id: request.id, title: name, reason: aboutOf(request), href, at: request.at },
              from: { name, href },
              ...(found?.item == null
                ? {}
                : { item: { store: found.item.store, id: found.item.id } }),
            },
          ]
        },
      ),
    )
  })

  /** Waits for what I say; nothing waits any more once the session is stopped. */
  const ask = Effect.fnUntraced(function* (
    session: string,
    request: SessionRequest,
    always: Effect.Effect<void>,
  ) {
    const answer = yield* Deferred.make<SessionAnswer>()
    const asked = yield* OnAsk
    const told = Effect.andThen(showWaiting, publish(session))
    const side = yield* parts.spaces
    const of = (yield* kept.get).find(({ id }) => id === session)
    const withSpace = of !== undefined && (yield* side.takes(of, request))
    return yield* Effect.acquireUseRelease(
      Effect.sync(() => questions.set(request.id, { session, request, answer, always, withSpace })),
      () =>
        told.pipe(
          Effect.andThen(
            of === undefined ? Effect.void : side.hear({ type: "asked", session: of, request }),
          ),
          Effect.andThen(asked),
          Effect.andThen(Deferred.await(answer)),
        ),
      () =>
        Effect.andThen(
          Effect.sync(() => questions.delete(request.id)),
          told,
        ),
    )
  })

  const offeredTo = ({ origin }: KeptSession) =>
    Effect.gen(function* () {
      const shared = [...(yield* parts.tools).offers, ...(yield* hub.actions).map(offerOf)]
      if (origin === "dave") return [...shared, ...(yield* parts.daveTools).offers]
      if (origin === "me") return shared
      // It shows on its own page, not in an answer nobody reads.
      const others = shared.filter(({ id }) => !SHOWN_IN_ANSWERS.has(id))
      return [...others, ...(yield* parts.spaces).offers]
    })

  const permissionRequest = Effect.fnUntraced(function* (
    tool: string,
    about: Text,
    input: unknown,
    scope: PermissionScope,
    always: ReadonlyArray<string>,
  ) {
    return {
      ...{ kind: "permission", id: randomUUID(), at: yield* Clock.currentTimeMillis },
      ...{ tool, about, input: JSON.stringify(input ?? {}, null, 2), scope, always },
    } satisfies SessionRequest
  })
  const refusal = (answer: SessionAnswer) => {
    const failure = Failure.of(
      answer.type === "no" && answer.words !== ""
        ? `The person refused: ${answer.words}`
        : "The person refused. Stop, and wait for what they say.",
    )
    refused.add(failure)
    return failure
  }

  /**
   * What an orchestrator does, without waiting for me: once I am asked, it goes on, and what comes
   * of it is kept for it.
   */
  const meanwhile = Effect.fnUntraced(function* (
    space: string,
    tool: string,
    made: Effect.Effect<unknown, Failure>,
  ) {
    const asked = yield* Deferred.make<void>()
    const making = yield* made.pipe(
      Effect.provideService(OnAsk, Effect.asVoid(Deferred.succeed(asked, undefined))),
      Effect.forkIn(whole),
    )
    const first = yield* Effect.raceFirst(
      Fiber.await(making),
      Effect.as(Deferred.await(asked), null),
    ).pipe(Effect.onInterrupt(() => Fiber.interrupt(making)))
    if (first !== null) return yield* first
    const side = yield* parts.spaces
    const key = randomUUID()
    yield* side.waits(space, key, tool)
    yield* Fiber.await(making).pipe(
      Effect.flatMap((exit) => {
        const error = Exit.isFailure(exit) ? Cause.squash(exit.cause) : null
        return side.came(space, key, {
          asked: tool,
          refused: typeof error === "object" && error !== null && refused.has(error),
          data: (Exit.isSuccess(exit)
            ? { asked: tool, done: true, gave: exit.value ?? null }
            : {
                asked: tool,
                done: false,
                why: new Failure({ reason: Failure.reasonOf(exit.cause) }).message,
              }) as Schema.Json,
        })
      }),
      Effect.forkIn(whole),
    )
    return {
      waits: "The person is asked. Go on with the rest: you are told what comes of it.",
    }
  })
  const never = Failure.of("The person never allows this.")
  /** Uses a tool of Daive for a session, once I allow it. */
  const actIn = (session: KeptSession, item: WorkItem | null, workspace: Workspace | null) =>
    Effect.fnUntraced(function* (id: string, given: unknown, judged: boolean) {
      const { mode, title } = yield* find(session.id)
      const side = yield* parts.spaces
      const space = followedBy(session)
      const use =
        (yield* parts.tools).find(id) ?? (space === null ? undefined : side.find(space, id))
      const own =
        session.origin === "dave"
          ? (yield* parts.daveTools).find(id, (href) => tell(session.id, { type: "show", href }))
          : undefined
      const asking = Effect.fnUntraced(function* (
        about: Text,
        scope: PermissionScope,
        what: string,
        always: Effect.Effect<void> | null,
      ) {
        const all = always === null ? [] : [what]
        const request = yield* permissionRequest(id, about, given, scope, all)
        const answer = yield* ask(session.id, request, always ?? Effect.void)
        if (answer.type !== "yes" && answer.type !== "always") return yield* refusal(answer)
      })
      /** Goes on once I let it: what I never allow comes first, then my wish of a plan. */
      const letting = Effect.fnUntraced(function* (
        offered: Offered,
        about: Text,
        scope: PermissionScope,
        {
          plans,
          isFree,
          cited: to = null,
        }: {
          readonly plans: boolean
          readonly isFree: boolean
          readonly cited?: string | null
        },
      ) {
        const permission = yield* permissions.of(offered)
        if (permission === "deny") return yield* never
        if (space !== null) {
          // What I always allow is for what I follow. Here, it is what I ticked for this space. A
          // file of the project says itself that it only reads: that is not for it to say.
          const isRead =
            offered.digest === undefined &&
            offered.action.effect === "read" &&
            permission === "allow"
          if (isRead || isFree || (yield* side.lets(space, offered, to))) return
          // Each session of others is asked for alone.
          const always = offered.id.startsWith("sessions.")
            ? null
            : Effect.orDie(side.letAlways(space, offered))
          yield* asking(about, "space", offered.id, always)
          // I may answer long after.
          return yield* side.goesOn(space)
        }
        if (!plans && (permission === "allow" || isFree)) return
        // What I allow is not for when I asked for a plan first.
        const always = plans ? null : Effect.orDie(permissions.permit([offered], "allow"))
        yield* asking(about, scope, offered.id, always)
      })
      const safe = judged && mode === "auto"
      const caller: CallerOf = {
        ...{ workspace, item, depth: 0 },
        ...{ folder: session.folder, branch: session.branch },
        by: { type: "session", id: session.id, name: title },
      }
      if (use !== undefined) {
        const { needs, run } = yield* use(given).pipe(Effect.provideService(Caller, caller))
        const made = Effect.provideService(run, Caller, caller)
        if (needs === null) return yield* made
        const plans = mode === "plan"
        const { permission, about, once } = needs
        const pointed = cited.get(session.id)
        // What changed since I sent it is not what I cited.
        const isCited =
          !plans &&
          pointed?.has(needs.cited) === true &&
          pointed.get(needs.cited) === permission.digest
        if (isCited && once) pointed.delete(needs.cited)
        const isFree =
          isCited || safe || (session.origin === "dave" && (yield* settings).dave === "allow")
        return yield* letting(permission, about, once ? "start" : "this", {
          ...{ plans, isFree, cited: needs.cited },
        }).pipe(
          Effect.andThen(made),
          // One that did not start was not started.
          Effect.tapError(() =>
            Effect.sync(() => {
              if (isCited && once) pointed.set(needs.cited, permission.digest)
            }),
          ),
        )
      }
      if (own !== undefined) {
        const input = yield* own.read(given)
        const same =
          own.action === null
            ? (yield* parts.tools).sameAs(id)
            : yield* Effect.orElseSucceed(hub.action(own.action), () => null)
        if (same !== null && (yield* permissions.of(same)) === "deny") return yield* never
        const always = allowed.get(session.id) ?? new Set()
        const plans = mode === "plan"
        const isFree = safe || always.has(id) || (yield* settings).dave === "allow"
        if (own.asks && (plans || !isFree)) {
          yield* asking(
            yield* aboutSame(own.action === null ? null : same, given, own.about),
            "here",
            id,
            plans ? null : Effect.sync(() => void allowed.set(session.id, always.add(id))),
          )
        }
        return yield* own.make(input).pipe(Effect.provideService(Caller, caller))
      }
      const offered = yield* hub.action(id)
      const { action } = offered
      const input = yield* readInput(id, action.input)(given)
      const writes = action.effect === "write"
      yield* letting(offered, writes ? yield* action.about(input) : action.title, "rules", {
        ...{ plans: mode === "plan" && writes, isFree: safe },
      })
      return yield* action.run(input).pipe(Effect.provideService(Caller, caller))
    })

  const act = (...[session, ...where]: Parameters<typeof actIn>): ReturnType<typeof actIn> => {
    const make = actIn(session, ...where)
    const space = followedBy(session)
    return space === null
      ? make
      : (id, given, judged) => meanwhile(space, id, make(id, given, judged))
  }

  const askFor = (session: string) =>
    Effect.fnUntraced(function* (request: TalkRequest) {
      const at = yield* Clock.currentTimeMillis
      const id = randomUUID()
      switch (request.type) {
        case "question":
          return yield* ask(
            session,
            { kind: "question", id, at, questions: request.questions },
            Effect.void,
          )
        case "plan":
          return yield* ask(session, { kind: "plan", id, at, plan: request.plan }, Effect.void)
        case "tool": {
          const { tool, input, rules } = request
          // Claude Code is not told of those on files: whole, they reach the entire computer.
          const { allow } = yield* permissions.rules.get
          if (rules.length > 0 && rules.every((rule) => allow.includes(rule))) {
            return { type: "yes" } as const
          }
          return yield* ask(
            session,
            yield* permissionRequest(tool, words("usesTool", { tool }), input, "rules", rules),
            Effect.orDie(permissions.place(rules, "allow")),
          )
        }
      }
    })

  const historyOf = Effect.fnUntraced(function* (session: KeptSession) {
    if (!session.begun) return []
    const names = (yield* offeredTo(session)).map(({ id }) => id)
    return yield* claude.history(session.id, session.folder, names)
  })
  /** What was said in it, read once and then followed. */
  const threadOf = Effect.fnUntraced(function* (session: KeptSession) {
    const known = threads.get(session.id)
    if (known !== undefined) return known
    const read = yield* Thread.of(yield* historyOf(session))
    // Another page may have read it meanwhile.
    const thread = threads.get(session.id) ?? read
    threads.set(session.id, thread)
    return thread
  })
  const forgetThread = (id: string) => {
    if (!live.has(id) && threads.get(id)?.isWatched === false) threads.delete(id)
  }

  const note = (id: string, text: Text) =>
    Effect.gen(function* () {
      const at = yield* Clock.currentTimeMillis
      yield* put(id, { kind: "note", id: randomUUID(), at, tone: "danger", text })
    })

  /** What is not waited for any more, once it is told or kept. */
  const readOf = (id: string, runs: ReadonlyArray<string | null>) =>
    runs.every((run) => run === null)
      ? Effect.void
      : edit(id, ({ awaits = [], ...one }) => {
          const left = awaits.filter((run) => !runs.includes(run))
          return left.length === 0 ? one : { ...one, awaits: left }
        })
  /** A turn is over: what was said before it is read. */
  const read = Effect.fnUntraced(function* (id: string, running: Live) {
    running.mine = running.mine
      .map((one) => ({ ...one, turns: one.turns - 1 }))
      .filter(({ turns }) => turns > 0)
    const left = running.unread.map((one) => ({ ...one, turns: one.turns - 1 }))
    running.unread = left.filter(({ turns }) => turns > 0)
    yield* Effect.orDie(
      readOf(
        id,
        left.filter(({ turns }) => turns <= 0).map(({ run }) => run),
      ),
    )
  })
  /** Keeps for my next message what it did not read. */
  const missIn = Effect.fnUntraced(function* (
    id: string,
    missed: ReadonlyArray<Pick<Unread, "told" | "run">>,
  ) {
    if (missed.length === 0) return
    yield* edit(id, ({ unheard = [], ...one }) => ({
      ...one,
      unheard: [...unheard, ...missed.map(({ told }) => told)],
    }))
    yield* readOf(
      id,
      missed.map(({ run }) => run),
    )
  })

  /** Tells the spaces a session is in that its turn is over. */
  const endedIn = Effect.fnUntraced(function* (id: string, why: Text | null, cost: number) {
    const problem = why === null ? null : new Failure({ reason: why }).message
    const session = (yield* kept.get).find((one) => one.id === id)
    const side = yield* parts.spaces
    yield* side.spent(session?.space ?? null, cost)
    if (session === undefined) return
    const said = threads.get(id)?.entries.findLast(({ kind }) => kind === "claude")
    const words = said?.kind === "claude" ? said.text : ""
    yield* side.hear({ type: "ended", session, problem, words })
  })

  /** What the process of `scope` says: another may have taken its place. */
  const heard = (id: string, scope: Scope.Closeable) =>
    Effect.fnUntraced(function* (news: Heard) {
      const now = live.get(id)
      const running = now?.scope === scope ? now : undefined
      const at = yield* Clock.currentTimeMillis
      switch (news.type) {
        case "entry":
          // It goes on by itself when something it left in the background is over.
          if (running !== undefined && !running.working && news.entry.kind !== "note") {
            running.working = true
            yield* publish(id)
          }
          if (news.entry.kind === "claude" && !news.entry.writing) {
            yield* Effect.forkIn(parts.remember(news.entry.text), whole)
          }
          return yield* put(id, news.entry)
        case "mode":
          return yield* Effect.orDie(edit(id, (one) => ({ ...one, mode: news.mode })))
        case "ended":
          if (running !== undefined) {
            running.working = false
            running.idleSince = at
            yield* read(id, running)
          }
          if (news.problem !== null) yield* note(id, literal(news.problem))
          yield* Effect.orDie(edit(id, (one) => ({ ...one, lastAt: at })))
          return yield* endedIn(id, news.problem === null ? null : literal(news.problem), news.cost)
        case "background":
          if (running !== undefined) running.background = news.count
          return
        case "gone":
          gone.add(scope)
          if (running !== undefined) {
            live.delete(id)
            yield* Effect.orDie(missIn(id, running.unread))
          }
          if (news.problem !== null) yield* note(id, news.problem)
          yield* publish(id)
          // It died at work: nothing else says that its turn is over.
          if (running?.working === true) yield* endedIn(id, news.problem ?? CUT, 0)
          forgetThread(id)
      }
    })

  /** Whose set up of Claude Code it follows. A folder of its own, empty, has none. */
  const trustedIn = ({ origin, folder, branch }: KeptSession, workspace: Workspace | null) => {
    if (origin === "dave") return parts.projectFolder
    if (origin === "space") return null
    if (workspace?.trusted !== true) return null
    return branch !== null || folder === workspace.path ? workspace.path : null
  }

  const wake = Effect.fnUntraced(
    function* (session: KeptSession): Effect.fn.Return<Live, Failure> {
      const running = live.get(session.id)
      if (running !== undefined) return running
      yield* threadOf(session)
      const { mine } = yield* settings
      const item =
        session.item === null
          ? null
          : yield* Effect.orElseSucceed(stores.find(session.item), () => null)
      const workspace =
        session.workspace === null
          ? null
          : yield* Effect.orElseSucceed(workspaces.find(session.workspace), () => null)
      // Claude Code may have failed before it wrote anything: there is then nothing to resume.
      const begun =
        session.begun && (yield* claude.history(session.id, session.folder, [])).length > 0
      const scope = yield* Scope.fork(whole)
      const followed = followedBy(session)
      const talk = yield* claude
        .converse({
          ...{ id: session.id, begun, folder: session.folder },
          ...{ model: session.model, mode: session.mode },
          // What I set up for Claude Code could act without Daive: an orchestrator has none of it.
          mine: mine && followed === null,
          tools: followed === null ? undefined : ORCHESTRATOR_TOOLS,
          trusted: trustedIn(session, workspace),
          instructions: [
            SESSION,
            session.origin === "dave" ? DAVE : null,
            followed === null ? null : yield* (yield* parts.spaces).instructions(followed),
            session.item === null
              ? null
              : `This session is about an item of the store ${session.item.store}, whose id is ${session.item.id}. What others wrote in it comes with the first message, in <daive-item>.`,
          ]
            .filter((part) => part !== null)
            .join("\n\n"),
          actions: offeredTo(session),
          act: act(session, item, workspace),
          rules: permissions.rules,
          readOutside: parts.readOutside,
          ask: askFor(session.id),
          heard: heard(session.id, scope),
        })
        .pipe(
          Scope.provide(scope),
          Effect.onError((cause) => Scope.close(scope, Exit.failCause(cause))),
        )
      const started: Live = {
        ...{ talk, scope, working: false, background: 0, isNew: !begun },
        idleSince: yield* Clock.currentTimeMillis,
        ...{ unread: [], mine: [] },
      }
      if (gone.has(scope)) return yield* Failure.of("Claude Code stopped as soon as it started.")
      live.set(session.id, started)
      return started
    },
    (woken, { id }) => inTurn(id)(woken),
  )
  const sleep = (id: string, isWanted: (running: Live) => boolean = () => true) =>
    // Two processes would write in the same transcript.
    inTurn(id)(
      Effect.gen(function* () {
        const running = live.get(id)
        if (running === undefined || !isWanted(running)) return
        live.delete(id)
        yield* Scope.close(running.scope, Exit.void)
        // Idle, it has read all there was.
        yield* running.working
          ? missIn(id, running.unread)
          : readOf(
              id,
              running.unread.map(({ run }) => run),
            )
        yield* publish(id)
        if (running.working) yield* endedIn(id, CUT, 0)
        forgetThread(id)
      }),
    )

  // One that waits for me that long gives its memory back: it wakes up as it was.
  yield* Effect.gen(function* () {
    yield* Effect.sleep("1 minute")
    const now = yield* Clock.currentTimeMillis
    const { sleepAfter } = yield* settings
    for (const id of [...live.keys()]) {
      yield* sleep(
        id,
        ({ working, background, idleSince }) =>
          !working &&
          background === 0 &&
          requestsOf(id).length === 0 &&
          now - idleSince > sleepAfter * 60_000,
      )
    }
    for (const id of [...threads.keys()]) forgetThread(id)
  }).pipe(
    Effect.catchCause((cause) => Effect.logWarning("A session could not sleep", cause)),
    Effect.forever,
    Effect.forkScoped,
  )

  /** Says something to Claude, and shows it as `entry`. */
  const deliver = Effect.fnUntraced(function* (
    session: KeptSession,
    said: Omit<Words, "id" | "item">,
    entryOf: (said: {
      readonly id: string
      readonly at: number
    }) => Extract<ThreadEntry, { readonly kind: "me" | "told" }>,
  ) {
    const { id } = session
    const running = yield* wake(session)
    const turns = running.working ? 2 : 1
    running.working = true
    const at = yield* Clock.currentTimeMillis
    const entry = randomUUID()
    const made = entryOf({ id: entry, at })
    yield* put(id, made)
    yield* edit(id, (one) => ({
      ...one,
      ...{ begun: true, open: true, lastAt: at },
      title: one.title === "" ? titleFrom(made.text) : one.title,
    }))
    const { item } = session
    const about =
      item === null || !running.isNew
        ? null
        : yield* Effect.orElseSucceed(stores.tell(item), () => item.title)
    running.isNew = false
    return yield* running.talk
      .say({ id: entry, ...said, item: about })
      .pipe(Effect.as({ id: entry, running, turns }))
  })

  const fiveHours = Effect.map(parts.quotas, ({ windows }) =>
    windows.find(({ kind }) => kind === "session"),
  ).pipe(
    Effect.timeout(QUOTA_WAIT),
    // With an API key there is none: how many times it goes on is what stops it then.
    Effect.orElseSucceed(() => undefined),
    Effect.map((found) => found ?? null),
  )
  const aloneIn = (id: string) => {
    const known = alone.get(id) ?? { times: 0, since: null }
    alone.set(id, known)
    return known
  }
  /** Why a session waits for me, though something is said in it; `null` while it goes on. */
  const waitsIn = Effect.fnUntraced(function* ({ id, space }: KeptSession) {
    // What an orchestrator and what it starts may use is the limit of their space.
    if (space !== undefined) return null
    const { goesOn, goesOnQuota } = yield* settings
    const known = aloneIn(id)
    if (known.times >= goesOn) return words("wentOn", { count: known.times })
    const now = yield* fiveHours
    // I said something meanwhile: all starts again from there.
    if (now === null || alone.get(id) !== known) return null
    known.since ??= now
    const used = isSameWindow(known.since.resetsAt, now.resetsAt)
      ? now.used - known.since.used
      : now.used
    return used >= goesOnQuota ? words("usedQuota", { used: Math.round(used) }) : null
  })
  const tellIn = Effect.fnUntraced(function* (
    session: KeptSession,
    told: Told,
    run: string | null = null,
  ) {
    const { id, running, turns } = yield* deliver(
      session,
      { text: toldAs(told), images: [], page: null },
      (said) => ({ kind: "told", ...said, ...told }),
    )
    running.unread = [...running.unread, { id, told, run, turns }]
    return id
  })
  /** What is said in a session by another than me, unless it waits for me. */
  const goOn = (id: string, told: Told, run: string | null = null) =>
    inLine(id)(
      Effect.gen(function* () {
        const why = yield* waitsIn(yield* find(id))
        // Read last: I may have stopped it, or removed it, meanwhile.
        const session = yield* find(id)
        const side = yield* parts.spaces
        // It reads all that came at once, when it has nothing else to do.
        const followed = followedBy(session)
        if (followed !== null) {
          yield* side.tell(followed, told)
          return yield* readOf(id, [run])
        }
        if (!session.open) return yield* new Failure({ reason: words("closedByMe") })
        if (yield* side.isPaused(session)) {
          return yield* new Failure({ reason: words("onStandby") })
        }
        if (held.has(id)) return yield* new Failure({ reason: words("stoppedByMe") })
        if (why !== null) return yield* new Failure({ reason: why })
        aloneIn(id).times += 1
        yield* tellIn(session, told, run)
      }),
    )
  type Other = CallerOf & { readonly by: Exclude<CallerOf["by"], { readonly type: "me" }> }
  const isOther = (caller: CallerOf | null): caller is Other =>
    caller !== null && caller.by.type !== "me"
  /** What another Claude says, by its name. */
  const wordsOf = ({ by }: Other, text: string): Told => ({
    from: {
      type: by.type === "session" ? "session" : "run",
      ...{ id: shortOf(by.id), name: by.name || "Claude" },
    },
    ended: null,
    text,
  })

  const send = Effect.fn("sessions.send")(function* (id: string, said: Said) {
    const session = yield* find(id)
    if (said.text.trim() === "" && said.images.length === 0) {
      return yield* Failure.of("There is nothing to say.")
    }
    const caller = yield* Caller
    if (isOther(caller)) {
      yield* goOn(id, wordsOf(caller, said.text))
      // What I let it do was for my message, not for this one.
      cited.delete(id)
      return
    }
    const known: Alone = { times: 0, since: null }
    alone.set(id, known)
    held.delete(id)
    yield* Effect.forkIn(
      Effect.map(fiveHours, (now) => {
        known.since ??= now
      }),
      whole,
    )
    // What I cite, I let it use. In what Claude drew, it is Claude that wrote it.
    if (said.drawn === true) cited.delete(id)
    else cited.set(id, yield* (yield* parts.tools).cite(said.text))
    yield* Effect.forkIn(parts.remember(said.text), whole)
    // Taken before it is said: two messages at once do not tell it twice.
    let told: ReadonlyArray<Told> = []
    yield* edit(id, ({ unheard = [], held: _, ...one }) => {
      told = unheard
      return one
    })
    yield* deliver(session, { ...said, told }, (entry) => ({
      ...{ kind: "me", ...entry, text: said.text, images: said.images.length },
    })).pipe(
      Effect.tap(({ id: entry, running, turns }) =>
        Effect.sync(() => {
          // One that waited for nothing is read at once.
          if (turns > 1) running.mine = [...running.mine, { id: entry, said, turns }]
        }),
      ),
      // It is said again with the next one.
      Effect.onError(() =>
        Effect.ignore(
          missIn(
            id,
            told.map((one) => ({ told: one, run: null })),
          ),
        ),
      ),
    )
  })

  const create = Effect.fnUntraced(function* (
    given: Pick<KeptSession, "origin" | "title" | "item" | "space"> & { readonly at: Station },
  ) {
    const { at: place, ...one } = given
    const { model, mode } = yield* settings
    const now = yield* Clock.currentTimeMillis
    const session: KeptSession = {
      ...one,
      id: randomUUID(),
      workspace: place.workspace?.id ?? null,
      folder: place.folder,
      branch: place.branch,
      model: model === "default" ? null : model,
      // What Dave may do is in his own setting.
      mode: one.origin === "me" ? mode : "default",
      createdAt: now,
      lastAt: now,
      open: true,
      begun: false,
    }
    yield* kept.update((all) => [session, ...all])
    yield* changes.publish
    return session
  })

  /** `all`: what I said meanwhile waits too. Otherwise it is read next. */
  const stopTurn = Effect.fnUntraced(function* (id: string, running: Live, all = false) {
    const before = running.unread
    const mine = all ? running.mine : []
    const cancelled = yield* running.talk.interrupt([...mine, ...before].map((one) => one.id))
    const kept = mine.filter((one) => cancelled.includes(one.id))
    running.mine = running.mine.filter((one) => !kept.includes(one))
    if (kept.length > 0) {
      unsaid.set(id, [...(unsaid.get(id) ?? []), ...kept.map(({ said }) => said)])
    }
    const isMissed = (one: Unread) => cancelled.includes(one.id)
    running.unread = running.unread.filter((one) => !isMissed(one))
    yield* missIn(id, before.filter(isMissed))
  })

  const close = Effect.fnUntraced(function* (id: string) {
    yield* find(id)
    yield* sleep(id)
    yield* edit(id, (one) => ({ ...one, open: false }))
  })

  return {
    all: Effect.map(kept.get, (all) =>
      [...all.filter(({ open }) => open), ...all.filter(({ open }) => !open)].map(shown),
    ),
    start: Effect.fn("sessions.start")(function* (given: {
      readonly item: WorkItem | null
      readonly prompt: string | null
      readonly at: Station
    }) {
      const { item, prompt, at } = given
      const caller = yield* Caller
      const starter =
        caller?.by.type === "session"
          ? yield* Effect.orElseSucceed(find(caller.by.id), () => null)
          : null
      const space = starter === null ? null : followedBy(starter)
      const session = yield* create({
        origin: "me",
        ...(space === null ? {} : { space }),
        title: item?.title ?? "",
        item:
          item === null
            ? null
            : { store: item.store, id: item.id, title: item.title, href: item.href },
        at,
      })
      if (prompt !== null) {
        // It is there, its folder too: why it says nothing is read in it.
        // Asked for by Dave, it is the work of a new session: it goes on with nothing.
        const opening = isOther(caller)
          ? tellIn(session, wordsOf(caller, prompt))
          : send(session.id, { text: prompt, images: [], page: null })
        yield* opening.pipe(
          Effect.catch(
            Effect.fnUntraced(function* ({ reason }) {
              yield* threadOf(session)
              yield* note(session.id, reason)
              yield* endedIn(session.id, reason, 0)
            }),
          ),
        )
      }
      return session.id
    }),
    send,
    /** Goes on with what `ended` gives, once the run a session started is over. */
    follow: Effect.fnUntraced(function* (
      id: string,
      run: string,
      ended: Effect.Effect<Told, Failure>,
    ) {
      yield* edit(id, ({ awaits = [], ...one }) => ({ ...one, awaits: [...awaits, run] }))
      yield* ended.pipe(
        Effect.flatMap((told) =>
          Effect.catch(
            goOn(id, told, run),
            Effect.fnUntraced(function* ({ reason }) {
              yield* missIn(id, [{ told, run }])
              // That I stopped it, or closed it, I know.
              const session = (yield* kept.get).find((one) => one.id === id)
              if (held.has(id) || session?.open === false) return
              yield* edit(id, (one) => ({ ...one, held: reason }))
            }),
          ),
        ),
        // What starts it may be over.
        Effect.provideService(Caller, null),
        Effect.catchCause((cause) =>
          Effect.logWarning("A session could not be told that its run ended", cause),
        ),
        Effect.forkIn(whole),
      )
    }),
    /** Keeps what a session was not told before Daive stopped. */
    missed: Effect.fnUntraced(function* (id: string, run: string, told: Told | null) {
      const session = (yield* kept.get).find((one) => one.id === id)
      const space = session === undefined ? null : followedBy(session)
      if (told === null) return yield* readOf(id, [run])
      if (space === null) return yield* missIn(id, [{ told, run }])
      yield* (yield* parts.spaces).tell(space, told)
      yield* readOf(id, [run])
    }),
    awaited: Effect.map(kept.get, (all) =>
      all.flatMap(({ id, awaits = [] }) => awaits.map((run) => ({ session: id, run }))),
    ),
    /** What there is at a path I type in one. */
    paths: (id: string, typed: string) =>
      Effect.flatMap(find(id), ({ folder }) => pathsIn(folder, typed)),
    /** All that was said in one, whether its process runs or not. */
    said: Effect.fnUntraced(function* (id: string) {
      const session = yield* find(id)
      return threads.get(id)?.entries ?? (yield* historyOf(session))
    }),
    watch: (id: string): Stream.Stream<SessionNews, Failure> =>
      Stream.unwrap(
        Effect.gen(function* () {
          const session = yield* find(id)
          const thread = yield* threadOf(session)
          return Stream.concat(
            Stream.make<[SessionNews]>({ type: "session", session: shown(session) }),
            thread.follow,
          )
        }),
      ),
    interrupt: Effect.fnUntraced(function* (id: string) {
      yield* find(id)
      // Another one that stops it may write to it next.
      if (!isOther(yield* Caller)) held.add(id)
      const running = live.get(id)
      if (running !== undefined) yield* stopTurn(id, running)
    }),
    answer: Effect.fnUntraced(function* (id: string, request: string, answer: SessionAnswer) {
      const question = questions.get(request)
      if (question === undefined || question.session !== id) {
        return yield* Failure.of("It does not wait for an answer.")
      }
      // Mine alone from here: another answer meanwhile would say the contrary.
      questions.delete(request)
      if (answer.type === "always") yield* question.always
      yield* Deferred.succeed(question.answer, answer)
    }),
    rename: Effect.fnUntraced(function* (id: string, title: string) {
      yield* find(id)
      yield* edit(id, (one) => ({ ...one, title: title.trim() || one.title }))
    }),
    setModel: Effect.fnUntraced(function* (id: string, model: string | null) {
      yield* find(id)
      yield* live.get(id)?.talk.setModel(model) ?? Effect.void
      yield* edit(id, (one) => ({ ...one, model }))
    }),
    setMode: Effect.fnUntraced(function* (id: string, mode: SessionMode) {
      yield* find(id)
      yield* live.get(id)?.talk.setMode(mode) ?? Effect.void
      yield* edit(id, (one) => ({ ...one, mode }))
    }),
    open: Effect.fnUntraced(function* (id: string) {
      yield* find(id)
      yield* edit(id, (one) => ({ ...one, open: true }))
    }),
    close,
    remove: Effect.fnUntraced(function* (id: string) {
      const { folder, workspace, branch } = yield* find(id)
      yield* sleep(id)
      yield* kept.update((all) => all.filter((one) => one.id !== id))
      for (const known of [allowed, cited, alone, held, unsaid]) known.delete(id)
      // A run it started may still work there.
      if (workspace === null && !(yield* parts.worksIn(folder)))
        yield* workspaces.leave({ workspace: null, folder, branch })
      yield* changes.publish
    }),
    order: Effect.fnUntraced(function* (ids: ReadonlyArray<string>) {
      const rank = (id: string) => {
        const at = ids.indexOf(id)
        return at < 0 ? ids.length : at
      }
      yield* kept.update((all) => all.toSorted((a, b) => rank(a.id) - rank(b.id)))
      yield* changes.publish
    }),
    commands: Effect.fnUntraced(function* (id: string) {
      const session = yield* find(id)
      const { talk } = yield* wake(session)
      return yield* talk.commands
    }),
    isWorking: (id: string) => Effect.sync(() => live.get(id)?.working === true),
    /** Lets me answer what its orchestrator does not. Nothing is asked twice. */
    handOver: Effect.fnUntraced(function* (requests: ReadonlyArray<string>) {
      const found = requests.flatMap((id) => {
        const question = questions.get(id)
        if (question?.withSpace !== true) return []
        question.withSpace = false
        return [question.session]
      })
      if (found.length === 0) return
      yield* showWaiting
      yield* Effect.forEach(new Set(found), publish, { discard: true })
    }),
    /** The conversation of the orchestrator of a space, which nobody starts but the space. */
    orchestrate: Effect.fnUntraced(function* (space: string, title: string) {
      const at = { workspace: null, folder: parts.projectFolder, branch: null }
      return (yield* create({ ...{ origin: "space", space, title, item: null }, at })).id
    }),
    /** Whether what was said under `entry` is still to be read. */
    isUnread: (id: string, entry: string) =>
      Effect.sync(() => live.get(id)?.unread.some((one) => one.id === entry) === true),
    /** Says no for me to all a session asks: it is over. */
    dismiss: Effect.fnUntraced(function* (id: string, words: string) {
      for (const [request, question] of [...questions]) {
        if (question.session !== id) continue
        questions.delete(request)
        yield* Deferred.succeed(question.answer, { type: "no", words })
      }
      yield* showWaiting
    }),
    /** What I said before a pause and was not read. */
    takeUnsaid: (id: string) =>
      Effect.sync(() => {
        const said = unsaid.get(id) ?? []
        unsaid.delete(id)
        return said
      }),
    /** Says something in a session as Daive, with all it was not told. Gives what it is known by. */
    tellAll: Effect.fnUntraced(function* (id: string, told: Told) {
      const session = yield* find(id)
      let missed: ReadonlyArray<Told> = []
      yield* edit(id, ({ unheard = [], held: _, ...one }) => {
        missed = unheard
        return one
      })
      let left = missed
      const keep = Effect.suspend(() =>
        Effect.ignore(
          missIn(
            id,
            left.map((one) => ({ told: one, run: null })),
          ),
        ),
      )
      return yield* Effect.gen(function* () {
        for (const one of missed) {
          yield* tellIn(session, one)
          left = left.slice(1)
        }
        return yield* tellIn(session, told)
      }).pipe(Effect.onError(() => keep))
    }),
    /** Stops those that work, and says which did. They go on with `tellAll`. */
    pause: (ids: ReadonlyArray<string>) =>
      Effect.filter(ids, (id) =>
        Effect.gen(function* () {
          const running = live.get(id)
          if (running?.working !== true) return false
          yield* Effect.ignore(stopTurn(id, running, true))
          return true
        }),
      ),
    /** Dave as I left it, or a new one. */
    dave: Effect.fnUntraced(function* (fresh: boolean) {
      const before = (yield* kept.get).find(({ origin, open }) => origin === "dave" && open)
      if (before !== undefined && !fresh) return before.id
      if (before !== undefined) yield* close(before.id)
      const { id } = yield* create({
        ...{ origin: "dave", title: "Dave", item: null },
        at: { workspace: null, folder: parts.projectFolder, branch: null },
      })
      return id
    }),
  }
})
export type Sessions = Effect.Success<ReturnType<typeof makeSessions>>
