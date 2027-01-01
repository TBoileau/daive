import { Effect, PubSub, Stream } from "effect"
import type { SessionNews, ThreadEntry } from "../../shared/sessions.ts"

/** What is said in a session, and the pages that follow it. */
export class Thread {
  readonly #entries = new Map<string, ThreadEntry>()
  readonly #news: PubSub.PubSub<SessionNews>
  #watchers = 0

  private constructor(news: PubSub.PubSub<SessionNews>, entries: ReadonlyArray<ThreadEntry>) {
    this.#news = news
    for (const entry of entries) this.#entries.set(entry.id, entry)
  }

  static readonly of = (entries: ReadonlyArray<ThreadEntry>) =>
    Effect.map(PubSub.unbounded<SessionNews>(), (news) => new Thread(news, entries))

  get isWatched() {
    return this.#watchers > 0
  }

  get entries(): ReadonlyArray<ThreadEntry> {
    return [...this.#entries.values()]
  }

  /** Adds an entry, or takes the place of the one that has its id. */
  put(entry: ThreadEntry) {
    this.#entries.set(entry.id, entry)
    return this.tell({ type: "entry", entry })
  }

  tell(news: SessionNews) {
    return Effect.asVoid(PubSub.publish(this.#news, news))
  }

  /** All there is, then what comes: nothing between the two is lost. */
  get follow(): Stream.Stream<SessionNews> {
    return Stream.unwrap(
      Effect.gen({ self: this }, function* () {
        const coming = yield* PubSub.subscribe(this.#news)
        yield* Effect.acquireRelease(
          Effect.sync(() => {
            this.#watchers += 1
          }),
          () =>
            Effect.sync(() => {
              this.#watchers -= 1
            }),
        )
        return Stream.concat(
          Stream.sync((): SessionNews => ({ type: "thread", entries: this.entries })),
          Stream.fromSubscription(coming),
        )
      }),
    )
  }
}
