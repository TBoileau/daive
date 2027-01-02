import type { Failure } from "@daive/sdk/plugin"
import { Effect, Exit } from "effect"
import type { Tracking } from "../shared/spaces.ts"

/** What a simulated orchestrator is told of: only what it reads in it. */
interface Happening {
  readonly kind: string
  readonly data: {
    readonly yours?: boolean
    readonly session?: string
    readonly asked?: string
    readonly done?: boolean
    readonly gave?: { readonly started?: string } | null
    readonly request?: { readonly id: string; readonly kind: string }
  } | null
}

/**
 * A simulated orchestrator: “follow @note/1 @note/2” works on these one after the other. It starts
 * the next when a session stops, allows what it may, and hands over what is asked in words.
 */
export const followWith = (
  act: (tool: string, input: unknown) => Effect.Effect<Exit.Exit<unknown, Failure>>,
  write: (text: string) => Effect.Effect<void>,
) => {
  const use = (name: string, input: unknown) => act(`daive.space.${name}`, input)
  const tracked = Effect.gen(function* () {
    const seen = yield* use("look", {})
    const { tracking } = (Exit.isSuccess(seen) ? seen.value : {}) as {
      readonly tracking?: Tracking | null
    }
    return tracking?.items ?? []
  })
  const track = (items: Tracking["items"]) =>
    use("track", {
      items: items.map(({ key, state, title, note }) => ({
        ...{ key, state, note, reference: key },
        // Until it is known by its name.
        ...(title === key ? {} : { title }),
      })),
    })
  /** Keeps which session works on an item. */
  const isOn = Effect.fnUntraced(function* (session: string) {
    const items = yield* tracked
    const next = items.findIndex(({ state }) => state === "todo")
    yield* track(
      items.map((one, at) => (at === next ? { ...one, state: "doing", note: session } : one)),
    )
  })
  const startNext = Effect.gen(function* () {
    const next = (yield* tracked).find(({ state }) => state === "todo")
    if (next === undefined) return yield* write("There is nothing left to start.")
    const started = yield* use("start", {
      ...{ on: next.key, prompt: `run work on ${next.key}` },
      why: "It is the next one in the order you gave.",
    })
    const given = (Exit.isSuccess(started) ? started.value : {}) as { readonly started?: string }
    if (given.started !== undefined) yield* isOn(given.started)
  })
  return {
    followed: Effect.fnUntraced(function* (references: ReadonlyArray<string>) {
      yield* track(
        references.map((key) => ({ key, state: "todo", title: key, href: null, note: "" })),
      )
      yield* startNext
      yield* write("I follow them.")
    }),
    happened: Effect.fnUntraced(function* (news: ReadonlyArray<Happening>) {
      for (const { kind, data } of news) {
        const { yours = false, session = "", request } = data ?? {}
        if (kind === "asks" && yours && request !== undefined) {
          const which = { session, request: request.id }
          if (request.kind === "question") {
            yield* use("hand_over", { ...which, why: "It changes what is done first." })
          } else {
            const say = request.kind === "plan" ? "approve" : "yes"
            yield* use("answer", { ...which, say, why: "It only reads, and you let me." })
          }
        }
        if (kind === "ended" && yours) {
          const items = yield* tracked
          if (items.some(({ note, state }) => note === session && state === "doing")) {
            yield* track(
              items.map((one) => (one.note === session ? { ...one, state: "review" } : one)),
            )
            yield* startNext
          }
        }
        if (data?.asked === "daive.space.start" && data.gave?.started !== undefined) {
          yield* isOn(data.gave.started)
        }
      }
      yield* write(`I read what happened: ${news.length}.`)
    }),
  }
}
