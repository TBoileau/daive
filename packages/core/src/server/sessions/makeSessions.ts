import { randomUUID } from "node:crypto"
import { literal, type Text } from "@daive/sdk/i18n"
import { Failure, type ValuesOf, type WaitingItem } from "@daive/sdk/plugin"
import { Changes, Documents, Waiting, type WorkItem } from "@daive/sdk/server"
import type { WorkState, Workspace } from "@daive/sdk/work"
import { Clock, Deferred, Effect, Exit, Schema, Scope, Stream } from "effect"
import type { Permission } from "../../shared/permission.ts"
import {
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
} from "../../shared/sessions.ts"
import { SessionsMessages } from "../../shared/sessionsMessages.ts"
import {
  type AutomationHub,
  type Offered,
  offerOf,
  readInput,
} from "../automations/AutomationHub.ts"
import { Caller, type CallerOf, type Station } from "../automations/Caller.ts"
import type { Permissions } from "../automations/makePermissions.ts"
import type { ClaudeCode, Heard, Talk, TalkRequest } from "../claude/ClaudeCode.ts"
import { keyedLock } from "../keyedLock.ts"
import type { Stores } from "../work/makeStores.ts"
import type { Workspaces } from "../work/Workspaces.ts"
import { DAVE, SESSION } from "./daveInstructions.ts"
import type { DaveTools } from "./daveTools.ts"
import { Thread } from "./Thread.ts"

const words = SessionsMessages.text

/** How long a title made from the first words is. */
const TITLE = 70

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
}

interface Question {
  readonly session: string
  readonly request: SessionRequest
  readonly answer: Deferred.Deferred<SessionAnswer>
  readonly always: Effect.Effect<void>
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
  /** What Dave has besides the others. */
  readonly daveTools: Effect.Effect<DaveTools>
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
  /** What I always allow of Dave, in each conversation alone. */
  const allowed = new Map<string, Set<string>>()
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
    const [asked] = requestsOf(id)
    if (asked !== undefined) return ASKS[asked.kind]
    const running = live.get(id)
    if (running?.working === true) return "working"
    return running !== undefined && begun ? "idle" : begun ? "asleep" : "new"
  }
  const shown = (one: KeptSession): Session => ({
    ...one,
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
      [...questions.values()].map(({ session, request }): WaitingItem => {
        const title = all.find(({ id }) => id === session)?.title ?? ""
        return {
          id: request.id,
          title: title === "" ? "Claude" : title,
          reason: aboutOf(request),
          href: sessionHref(session),
          at: request.at,
        }
      }),
    )
  })

  /** Waits for what I say; nothing waits any more once the session is stopped. */
  const ask = Effect.fnUntraced(function* (
    session: string,
    request: SessionRequest,
    always: Effect.Effect<void>,
  ) {
    const answer = yield* Deferred.make<SessionAnswer>()
    const told = Effect.andThen(showWaiting, publish(session))
    return yield* Effect.acquireUseRelease(
      Effect.sync(() => questions.set(request.id, { session, request, answer, always })),
      () => Effect.andThen(told, Deferred.await(answer)),
      () =>
        Effect.andThen(
          Effect.sync(() => questions.delete(request.id)),
          told,
        ),
    )
  })

  const offeredTo = ({ origin }: KeptSession) =>
    Effect.gen(function* () {
      const shared = (yield* hub.actions).map(offerOf)
      return origin === "dave" ? [...shared, ...(yield* parts.daveTools).offers] : shared
    })

  const permissionRequest = Effect.fnUntraced(function* (
    tool: string,
    about: Text,
    input: unknown,
    always: ReadonlyArray<string>,
  ) {
    return {
      ...{ kind: "permission", id: randomUUID(), at: yield* Clock.currentTimeMillis },
      ...{ tool, about, input: JSON.stringify(input ?? {}, null, 2), always },
    } satisfies SessionRequest
  })
  const refusal = (answer: SessionAnswer) =>
    Failure.of(
      answer.type === "no" && answer.words !== ""
        ? `The person refused: ${answer.words}`
        : "The person refused. Stop, and wait for what they say.",
    )

  const never = Failure.of("The person never allows this.")
  /** Uses a tool of Daive for a session, once I allow it. */
  const act = (session: KeptSession, item: WorkItem | null, workspace: Workspace | null) =>
    Effect.fnUntraced(function* (id: string, given: unknown, judged: boolean) {
      const { mode, title } = yield* find(session.id)
      const own =
        session.origin === "dave"
          ? (yield* parts.daveTools).find(id, (href) => tell(session.id, { type: "show", href }))
          : undefined
      const asking = Effect.fnUntraced(function* (about: Text, always: Effect.Effect<void> | null) {
        const request = yield* permissionRequest(id, about, given, always === null ? [] : [id])
        const answer = yield* ask(session.id, request, always ?? Effect.void)
        if (answer.type !== "yes" && answer.type !== "always") return yield* refusal(answer)
      })
      const safe = judged && mode === "auto"
      const caller: CallerOf = {
        ...{ workspace, item, depth: 0 },
        ...{ folder: session.folder, branch: session.branch },
        by: { type: "session", id: session.id, name: title },
      }
      if (own !== undefined) {
        const input = yield* own.read(given)
        const same =
          own.action === null
            ? null
            : yield* Effect.orElseSucceed(hub.action(own.action), () => null)
        if (same !== null && (yield* permissions.of(same)) === "deny") return yield* never
        const always = allowed.get(session.id) ?? new Set()
        if (own.asks && !safe && !always.has(id) && (yield* settings).dave === "ask") {
          yield* asking(
            yield* aboutSame(same, given, own.about),
            Effect.sync(() => void allowed.set(session.id, always.add(id))),
          )
        }
        return yield* own.make(input).pipe(Effect.provideService(Caller, caller))
      }
      const offered = yield* hub.action(id)
      const { action } = offered
      const input = yield* readInput(id, action.input)(given)
      const permission = yield* permissions.of(offered)
      if (permission === "deny") return yield* never
      // What I allow is not for when I asked for a plan first.
      const plans = mode === "plan" && action.effect === "write"
      if (plans || (permission === "ask" && !safe)) {
        yield* asking(
          action.effect === "write" ? yield* action.about(input) : action.title,
          plans ? null : Effect.orDie(permissions.permit([offered], "allow")),
        )
      }
      return yield* action.run(input).pipe(Effect.provideService(Caller, caller))
    })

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
            yield* permissionRequest(tool, words("usesTool", { tool }), input, rules),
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
          return yield* put(id, news.entry)
        case "mode":
          return yield* Effect.orDie(edit(id, (one) => ({ ...one, mode: news.mode })))
        case "ended":
          if (running !== undefined) {
            running.working = false
            running.idleSince = at
          }
          if (news.problem !== null) yield* note(id, literal(news.problem))
          return yield* Effect.orDie(edit(id, (one) => ({ ...one, lastAt: at })))
        case "background":
          if (running !== undefined) running.background = news.count
          return
        case "gone":
          gone.add(scope)
          if (running !== undefined) live.delete(id)
          if (news.problem !== null) yield* note(id, news.problem)
          yield* publish(id)
          forgetThread(id)
      }
    })

  /** Whose set up of Claude Code it follows. A folder of its own, empty, has none. */
  const trustedIn = ({ origin, folder, branch }: KeptSession, workspace: Workspace | null) => {
    if (origin === "dave") return parts.projectFolder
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
      const talk = yield* claude
        .converse({
          ...{ id: session.id, begun, folder: session.folder },
          ...{ model: session.model, mode: session.mode, mine },
          trusted: trustedIn(session, workspace),
          instructions: [
            SESSION,
            session.origin === "dave" ? DAVE : null,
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
        yield* publish(id)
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

  const send = Effect.fn("sessions.send")(function* (
    id: string,
    said: {
      readonly text: string
      readonly images: ReadonlyArray<SessionImage>
      readonly page: { readonly href: string; readonly title: string } | null
    },
  ) {
    const session = yield* find(id)
    if (said.text.trim() === "" && said.images.length === 0) {
      return yield* Failure.of("There is nothing to say.")
    }
    const running = yield* wake(session)
    running.working = true
    const at = yield* Clock.currentTimeMillis
    const entry = randomUUID()
    yield* put(id, { kind: "me", id: entry, at, text: said.text, images: said.images.length })
    yield* edit(id, (one) => ({
      ...one,
      ...{ begun: true, open: true, lastAt: at },
      title: one.title === "" ? titleFrom(said.text) : one.title,
    }))
    const { item } = session
    const about =
      item === null || !running.isNew
        ? null
        : yield* Effect.orElseSucceed(stores.tell(item), () => item.title)
    running.isNew = false
    yield* running.talk.say({ id: entry, ...said, item: about })
  })

  const create = Effect.fnUntraced(function* (
    given: Pick<KeptSession, "origin" | "title" | "item"> & { readonly at: Station },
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
      mode: one.origin === "dave" ? "default" : mode,
      createdAt: now,
      lastAt: now,
      open: true,
      begun: false,
    }
    yield* kept.update((all) => [session, ...all])
    yield* changes.publish
    return session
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
      const session = yield* create({
        origin: "me",
        title: item?.title ?? "",
        item:
          item === null
            ? null
            : { store: item.store, id: item.id, title: item.title, href: item.href },
        at,
      })
      if (prompt !== null) {
        // It is there, its folder too: why it says nothing is read in it.
        yield* send(session.id, { text: prompt, images: [], page: null }).pipe(
          Effect.catch(({ reason }) => Effect.andThen(threadOf(session), note(session.id, reason))),
        )
      }
      return session.id
    }),
    send,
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
      yield* live.get(id)?.talk.interrupt ?? Effect.void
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
      allowed.delete(id)
      if (workspace === null) yield* workspaces.leave({ workspace: null, folder, branch })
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
