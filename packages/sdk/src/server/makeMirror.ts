import { Clock, Data, type Duration, Effect, FiberMap, Schema, Semaphore, Stream } from "effect"
import { literal, type Text } from "../i18n/index.ts"
import { Failure, type SourceStatus, type WaitingItem } from "../plugin/index.ts"
import { type Contract, Contracts } from "./Contracts.ts"
import { Changes, Documents, Waiting } from "./services.ts"

/** What a source could read of its list, when some of it did not answer. */
export class PartlyListed<Item> extends Data.TaggedError("PartlyListed")<{
  readonly items: ReadonlyArray<Item>
  readonly reason: Text
  /** Whether an item is of what did not answer: what was last read of it stays. */
  readonly misses: (item: Item) => boolean
}> {}

/** Lists each part of a source, a repository for instance: one that fails keeps none from the rest. */
export const listParts = Effect.fnUntraced(function* <Part, Item>(
  parts: ReadonlyArray<Part>,
  options: {
    readonly nameOf: (part: Part) => string
    readonly list: (part: Part) => Effect.Effect<ReadonlyArray<Item>, Failure>
    readonly isOf: (item: Item, part: Part) => boolean
  },
) {
  const [read, failed] = yield* Effect.partition(
    parts,
    (part) => Effect.mapError(options.list(part), (failure) => ({ part, failure })),
    { concurrency: 4 },
  )
  const items = read.flat()
  const [first] = failed
  if (first === undefined) return items
  return yield* new PartlyListed<Item>({
    items,
    reason: literal(`${options.nameOf(first.part)}: ${first.failure.message}`),
    misses: (item) => failed.some(({ part }) => options.isOf(item, part)),
  })
})

/** What a mirror asks of a source: everything it has that matters here. */
export interface Mirrored<Item> {
  readonly id: string
  readonly name: Text
  readonly list: Effect.Effect<ReadonlyArray<Item>, Failure | PartlyListed<Item>>
  /** Says when to read it again, for a source that knows; it is read from time to time anyway. */
  readonly changes?: Stream.Stream<unknown>
  /** How often that is, when it is not for the plugin to say. Asked again at each change. */
  readonly every?: Effect.Effect<Duration.Input>
}

/** What was last read from a source, and why it is not fresher. */
export interface Feed<Item, Source> {
  readonly source: Source
  readonly items: ReadonlyArray<Item>
  /** In ms since the epoch; `null` before the first read. */
  readonly readAt: number | null
  readonly problem: Text | null
}

export interface Mirror<Item, Source> {
  readonly feeds: Effect.Effect<ReadonlyArray<Feed<Item, Source>>>
  /** The item, and the source it comes from. */
  readonly find: (
    id: string,
  ) => Effect.Effect<{ readonly item: Item; readonly source: Source }, Failure>
  /** Reads every source now. A source that fails keeps what it had. */
  readonly refresh: Effect.Effect<void>
  /** Changes an item in its source: what came of it is shown without reading it all again. */
  readonly change: (
    id: string,
    run: (item: Item, source: Source) => Effect.Effect<Item, Failure>,
  ) => Effect.Effect<void, Failure>
  /** Creates one in `place`, whose id starts with the one of its source. */
  readonly create: (
    place: string,
    run: (source: Source) => Effect.Effect<Item, Failure>,
  ) => Effect.Effect<Item, Failure>
}

/** What a source held, and what it holds now. */
export interface Renewal<Item> {
  readonly before: ReadonlyArray<Item>
  readonly after: ReadonlyArray<Item>
  /** When `before` was read. */
  readonly since: number
}

/** Clocks differ a little, and a list may have been asked just before something was created. */
const MARGIN = 5 * 60 * 1000

/** Whether something of then is news. What is old may only now be listed: nothing happened. */
export const isNews = (at: number, { since }: { readonly since: number }) => at > since - MARGIN

interface Reader<Source> {
  readonly source: Source
  readonly lock: Semaphore.Semaphore
  /** How many items were `put`: a list asked before one of them does not have it. */
  puts: number
  problem: Text | null
}

/** How fresh a feed is, as its page shows it. */
export const statusOf = <Item, Source extends Mirrored<Item>>({
  source: { id, name },
  readAt,
  problem,
}: Feed<Item, Source>): SourceStatus => ({ id, name, readAt, problem })

/**
 * A copy of what the sources of a contract hold, read from time to time and kept in a file: pages
 * show it at once, and still do when a source no longer answers.
 */
export const makeMirror = Effect.fn("makeMirror")(function* <
  Item extends { readonly id: string },
  Encoded,
  Source extends Mirrored<Item>,
>(options: {
  /** The document it is kept in. */
  readonly name: string
  readonly contract: Contract<Source>
  readonly item: Schema.Codec<Item, Encoded>
  readonly every: Duration.Input
  /** What of it waits for me, on the home page, unless I said I do not want it there. */
  readonly waiting?: {
    readonly settings: {
      readonly get: Effect.Effect<{ readonly waiting: boolean }>
      readonly changes: Stream.Stream<unknown>
    }
    readonly among: (feeds: ReadonlyArray<Feed<Item, Source>>) => ReadonlyArray<WaitingItem>
  }
  /** Each time a source holds something else. Not for its first read: all of it would look new. */
  readonly onRenewal?: (renewal: Renewal<Item>) => Effect.Effect<void>
}) {
  const contracts = yield* Contracts
  const changes = yield* Changes
  const documents = yield* Documents
  const home = yield* Waiting
  const held = yield* documents.open(
    options.name,
    Schema.Record(Schema.String, Schema.Array(options.item)),
    {},
  )
  // Apart: it changes at each read, and what was read hardly ever does.
  const readAts = yield* documents.open(
    `${options.name}-at`,
    Schema.Record(Schema.String, Schema.Number),
    {},
  )
  const readers = new Map<string, Reader<Source>>()
  const fibers = yield* FiberMap.make<string>()

  const feeds = Effect.map(Effect.all([held.get, readAts.get]), ([items, times]) =>
    [...readers.values()].map(
      ({ source, problem }): Feed<Item, Source> => ({
        source,
        items: items[source.id] ?? [],
        readAt: times[source.id] ?? null,
        problem,
      }),
    ),
  )
  const showWaiting = Effect.gen(function* () {
    if (options.waiting === undefined) return
    const { settings, among } = options.waiting
    yield* home.show((yield* settings.get).waiting ? among(yield* feeds) : [])
  })
  const tell = Effect.andThen(showWaiting, changes.publish)

  /** Keeps what a source holds now, when it is something else, and says what came of it. */
  const keep = Effect.fnUntraced(function* (
    id: string,
    next: (items: ReadonlyArray<Item>) => ReadonlyArray<Item>,
  ) {
    const now = (yield* held.get)[id]
    if (now !== undefined && JSON.stringify(now) === JSON.stringify(next(now))) return
    let renewal: Omit<Renewal<Item>, "since"> | null = null
    yield* held.update((all) => {
      const before = all[id]
      const after = next(before ?? [])
      renewal = before === undefined ? null : { before, after }
      return { ...all, [id]: after }
    })
    const since = (yield* readAts.get)[id] ?? (yield* Clock.currentTimeMillis)
    if (renewal !== null && options.onRenewal !== undefined) {
      yield* options.onRenewal(Object.assign(renewal, { since }))
    }
  })

  const read = (reader: Reader<Source>) =>
    Effect.gen(function* () {
      const { source } = reader
      const list = source.list.pipe(
        Effect.map((items) => ({ items, misses: (_item: Item) => false, reason: null })),
        Effect.catchTag("PartlyListed", Effect.succeed),
      )
      let puts = reader.puts
      let listed = yield* list
      while (puts !== reader.puts) {
        puts = reader.puts
        listed = yield* list
      }
      const { items, misses, reason } = listed
      yield* keep(source.id, (before) => [...items, ...before.filter(misses)])
      const readAt = yield* Clock.currentTimeMillis
      yield* readAts.update((all) => ({ ...all, [source.id]: readAt }))
      reader.problem = reason
    }).pipe(
      Effect.catch((failure) =>
        Effect.sync(() => {
          reader.problem = failure.reason
        }),
      ),
      Effect.andThen(tell),
      reader.lock.withPermit,
    )

  const follow = Effect.fnUntraced(function* (sources: ReadonlyArray<Source>) {
    for (const [id, { source }] of readers) {
      if (sources.includes(source)) continue
      readers.delete(id)
      yield* FiberMap.remove(fibers, id)
      yield* tell
    }
    for (const source of sources) {
      if (readers.has(source.id)) continue
      const reader = { source, lock: yield* Semaphore.make(1), puts: 0, problem: null }
      readers.set(source.id, reader)
      const every = source.every ?? Effect.succeed(options.every)
      yield* Stream.make(null).pipe(
        Stream.concat(source.changes ?? Stream.empty),
        Stream.switchMap(() => Stream.unwrap(Effect.map(every, Stream.tick))),
        Stream.runForEach(() => read(reader)),
        FiberMap.run(fibers, source.id),
      )
    }
  })
  const followed = Effect.flatMap(contracts.sources(options.contract), follow)
  yield* followed
  yield* contracts.changes(options.contract).pipe(Stream.runForEach(follow), Effect.forkScoped)

  if (options.waiting !== undefined) {
    yield* options.waiting.settings.changes.pipe(
      Stream.runForEach(() => showWaiting),
      Effect.forkScoped,
    )
  }

  const find = Effect.fnUntraced(function* (id: string) {
    for (const { source, items } of yield* feeds) {
      const item = items.find((one) => one.id === id)
      if (item !== undefined) return { item, source }
    }
    return yield* Failure.of(`Nothing here is called "${id}".`)
  })
  const put = Effect.fnUntraced(function* (source: string, item: Item) {
    const reader = readers.get(source)
    if (reader !== undefined) reader.puts += 1
    yield* keep(source, (items) =>
      items.some((one) => one.id === item.id)
        ? items.map((one) => (one.id === item.id ? item : one))
        : [item, ...items],
    )
    yield* tell
  })
  const mirror: Mirror<Item, Source> = {
    feeds,
    find,
    refresh: followed.pipe(
      Effect.andThen(
        Effect.suspend(() =>
          Effect.forEach([...readers.values()], read, { concurrency: "unbounded", discard: true }),
        ),
      ),
    ),
    change: Effect.fnUntraced(function* (id, run) {
      const { item, source } = yield* find(id)
      yield* put(source.id, yield* run(item, source))
    }),
    create: Effect.fnUntraced(function* (place, run) {
      const sources = yield* contracts.sources(options.contract)
      const source = sources.find(({ id }) => place.startsWith(`${id}:`))
      if (source === undefined) return yield* Failure.of(`Nothing holds "${place}" now.`)
      const item = yield* run(source)
      yield* put(source.id, item)
      return item
    }),
  }
  return mirror
})
