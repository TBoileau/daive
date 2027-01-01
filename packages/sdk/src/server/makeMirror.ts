import { Clock, Data, type Duration, Effect, FiberMap, Schema, Semaphore, Stream } from "effect"
import { literal, type Text } from "../i18n/index.ts"
import { Failure, type SourceStatus } from "../plugin/index.ts"
import { type Contract, Contracts } from "./Contracts.ts"
import { Changes, Documents } from "./services.ts"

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
  const read = yield* Effect.forEach(parts, (part) => Effect.result(options.list(part)), {
    concurrency: 4,
  })
  const items = read.flatMap((one) => (one._tag === "Success" ? one.success : []))
  const failed = read.flatMap((one, index) => {
    const part = parts[index]
    return one._tag === "Failure" && part !== undefined ? [{ part, failure: one.failure }] : []
  })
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
  /** What a source answered to a change made here: shown without reading it all again. */
  readonly put: (source: string, item: Item) => Effect.Effect<void, Failure>
}

/** What a source held, and what it holds now. */
export interface Renewal<Item> {
  readonly before: ReadonlyArray<Item>
  readonly after: ReadonlyArray<Item>
  /** When `before` was read. */
  readonly since: number
}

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
  /** After each read and each change. */
  readonly onChange?: (feeds: ReadonlyArray<Feed<Item, Source>>) => Effect.Effect<void>
  /** Each time a source holds something else. Not for its first read: all of it would look new. */
  readonly onRenewal?: (renewal: Renewal<Item>) => Effect.Effect<void>
}) {
  type Held = { readonly items: ReadonlyArray<Item>; readonly readAt: number }
  const contracts = yield* Contracts
  const changes = yield* Changes
  const documents = yield* Documents
  const kept = yield* documents.open(
    options.name,
    Schema.Record(
      Schema.String,
      Schema.Struct({ items: Schema.Array(options.item), readAt: Schema.Number }),
    ),
    {},
  )
  const readers = new Map<string, Reader<Source>>()
  const fibers = yield* FiberMap.make<string>()

  const feeds = Effect.map(kept.get, (all) =>
    [...readers.values()].map(
      ({ source, problem }): Feed<Item, Source> => ({
        source,
        items: all[source.id]?.items ?? [],
        readAt: all[source.id]?.readAt ?? null,
        problem,
      }),
    ),
  )
  const tell = Effect.gen(function* () {
    if (options.onChange !== undefined) yield* options.onChange(yield* feeds)
    yield* changes.publish
  })

  /** Keeps what a source holds now, and says what came of it. */
  const keep = Effect.fnUntraced(function* (id: string, next: (held: Held) => Held) {
    const now = yield* Clock.currentTimeMillis
    let renewal: Renewal<Item> | null = null
    yield* kept.update((all) => {
      const held = all[id]
      const after = next(held ?? { items: [], readAt: now })
      renewal =
        held === undefined ? null : { before: held.items, after: after.items, since: held.readAt }
      return { ...all, [id]: after }
    })
    if (renewal !== null && options.onRenewal !== undefined) yield* options.onRenewal(renewal)
  })

  const read = (reader: Reader<Source>) =>
    Effect.gen(function* () {
      const { source } = reader
      let puts: number
      let listed: PartlyListed<Item> | ReadonlyArray<Item>
      do {
        puts = reader.puts
        listed = yield* source.list.pipe(Effect.catchTag("PartlyListed", Effect.succeed))
      } while (puts !== reader.puts)
      const readAt = yield* Clock.currentTimeMillis
      const now = listed
      if (now instanceof PartlyListed) {
        yield* keep(source.id, ({ items }) => ({
          items: [...now.items, ...items.filter(now.misses)],
          readAt,
        }))
        reader.problem = now.reason
      } else {
        yield* keep(source.id, () => ({ items: now, readAt }))
        reader.problem = null
      }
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
      yield* Stream.tick(options.every).pipe(
        Stream.merge(source.changes ?? Stream.empty),
        Stream.runForEach(() => read(reader)),
        FiberMap.run(fibers, source.id),
      )
    }
  })
  const followed = Effect.flatMap(contracts.sources(options.contract), follow)
  yield* followed
  yield* contracts.changes(options.contract).pipe(Stream.runForEach(follow), Effect.forkScoped)

  const mirror: Mirror<Item, Source> = {
    feeds,
    find: Effect.fnUntraced(function* (id) {
      for (const { source, items } of yield* feeds) {
        const item = items.find((one) => one.id === id)
        if (item !== undefined) return { item, source }
      }
      return yield* Failure.of(`Nothing here is called "${id}".`)
    }),
    refresh: followed.pipe(
      Effect.andThen(
        Effect.suspend(() =>
          Effect.forEach([...readers.values()], read, { concurrency: "unbounded", discard: true }),
        ),
      ),
    ),
    put: Effect.fnUntraced(function* (id, item) {
      const reader = readers.get(id)
      if (reader !== undefined) reader.puts += 1
      yield* keep(id, ({ items, readAt }) => ({
        items: items.some((one) => one.id === item.id)
          ? items.map((one) => (one.id === item.id ? item : one))
          : [item, ...items],
        readAt,
      }))
      yield* tell
    }),
  }
  return mirror
})
