import { Text } from "@daive/sdk/i18n"
import { Failure } from "@daive/sdk/plugin"
import {
  type Contracts,
  Documents,
  foundIn,
  type ReferenceKind,
  referenceContract,
} from "@daive/sdk/server"
import { PREFIX, type Reference, referencesIn, searchReferences, writtenAs } from "@daive/sdk/work"
import { Effect, Schema, Stream } from "effect"
import type { Cited } from "../../shared/work.ts"
import type { Data } from "../data/makeData.ts"
import type { MayRead } from "./mayRead.ts"

/** Of each prefix, the first that took it; and why the others are not cited. */
const readKinds = (all: ReadonlyArray<ReferenceKind>) => {
  const kinds = new Map<string, ReferenceKind>()
  const problems: Array<string> = []
  for (const kind of all) {
    const { prefix } = kind
    if (!PREFIX.test(prefix)) {
      problems.push(`"${prefix}" cannot be cited: a prefix is small letters, digits and -.`)
    } else if (kinds.has(prefix)) {
      problems.push(`Two plugins have "@${prefix}/": only what the first one has is cited so.`)
    } else kinds.set(prefix, kind)
  }
  return { kinds, problems }
}

/** What was shown of one: it is still named once it is gone. */
const Seen = Schema.Struct({
  ...{ title: Schema.String, icon: Schema.String, kind: Text, href: Schema.String },
  tint: Schema.NullOr(Schema.String),
})

/** How many are remembered: the last ones that were cited. */
const SEEN = 3000
/** How many references a list shows: I type more to find another. */
const SHOWN = 50

/** What can be pointed at, whichever plugin has it. */
export const makeReferences = Effect.fn("makeReferences")(function* ({
  contracts,
  data,
  mayRead,
}: {
  readonly contracts: Contracts["Service"]
  readonly data: Data
  readonly mayRead: MayRead
}) {
  const documents = yield* Documents
  const seen = yield* documents.open("cited", Schema.Record(Schema.String, Seen), {})
  const read = Effect.map(contracts.sources(referenceContract), readKinds)

  const said = new Set<string>()
  yield* contracts.changes(referenceContract).pipe(
    Stream.runForEach((all) =>
      Effect.forEach(
        readKinds(all).problems.filter((problem) => !said.has(problem)),
        (problem) => {
          said.add(problem)
          return Effect.logWarning(problem)
        },
      ),
    ),
    Effect.forkScoped,
  )
  const kindOf = Effect.fnUntraced(function* (prefix: string, how: "list" | "read") {
    const found = (yield* read).kinds.get(prefix)
    if (found === undefined) return yield* Failure.of(`Nothing is cited by "@${prefix}/".`)
    if (found.plugin !== undefined) yield* mayRead(found.plugin, how)
    return found
  })

  /** What each points at, or pointed at. One that never was is left out. */
  const resolve = Effect.fnUntraced(function* (
    asked: ReadonlyArray<Pick<Reference, "prefix" | "id">>,
  ) {
    const { kinds } = yield* read
    const before = yield* seen.get
    const byPrefix = new Map<string, Map<string, Omit<Reference, "prefix">>>()
    for (const prefix of new Set(asked.map((one) => one.prefix))) {
      const all = yield* Effect.orElseSucceed(
        kinds.get(prefix)?.all ?? Effect.succeed([]),
        () => [],
      )
      byPrefix.set(prefix, new Map(all.map((one) => [one.id, one])))
    }
    const found = asked.flatMap(({ prefix, id }): ReadonlyArray<Cited> => {
      const kind = kinds.get(prefix)
      const one = byPrefix.get(prefix)?.get(id)
      if (kind !== undefined && one !== undefined) {
        const icon = one.icon ?? kind.icon
        return [{ ...one, prefix, icon, kind: kind.name, available: true }]
      }
      const was = before[writtenAs({ prefix, id })]
      return was === undefined
        ? []
        : [{ ...was, prefix, id, detail: null, state: null, available: false }]
    })
    const fresh = found.filter((one) => {
      const was = before[writtenAs(one)]
      return one.available && (was?.title !== one.title || was.href !== one.href)
    })
    if (fresh.length > 0) {
      yield* seen
        .update((all) => {
          const kept = new Map(Object.entries(all))
          for (const { title, icon, kind, href, tint, ...one } of fresh) {
            kept.delete(writtenAs(one))
            kept.set(writtenAs(one), { title, icon: icon ?? "", kind, href, tint })
          }
          return Object.fromEntries([...kept].slice(-SEEN))
        })
        // They are shown all the same.
        .pipe(Effect.ignore)
    }
    return found
  })

  return {
    kinds: Effect.map(read, ({ kinds }) =>
      [...kinds.values()].map(({ prefix, name, icon }) => ({ prefix, name, icon })),
    ),
    search: Effect.fnUntraced(function* (prefix: string, typed: string) {
      const kind = yield* kindOf(prefix, "list")
      const all = (yield* kind.all).map((one) => ({ prefix, ...one }))
      return searchReferences(all, typed, SHOWN)
    }),
    read: Effect.fnUntraced(function* (prefix: string, id: string) {
      const kind = yield* kindOf(prefix, "read")
      return yield* kind.read(id, yield* data.named)
    }),
    /** The id a page asks by, of what is called `id`, or cited as `@prefix/id`. */
    idOf: Effect.fnUntraced(function* (prefix: string, id: string) {
      const kind = yield* kindOf(prefix, "list")
      const [cited] = referencesIn(id)
      const asked = cited?.prefix === prefix && cited.from === 0 ? cited.id : id
      if (kind.idOf !== undefined) return yield* kind.idOf(asked)
      return (yield* foundIn(yield* kind.all, asked)).id
    }),
    /** The item of a store it is. */
    item: Effect.fnUntraced(function* (prefix: string, id: string) {
      const { item } = yield* kindOf(prefix, "read")
      return yield* item?.(id) ?? Failure.of(`"@${prefix}/${id}" is no item of a store.`)
    }),
    resolve,
    /** Keeps the names of what a text points at, for when it is gone. */
    remember: (text: string) => {
      const cited = referencesIn(text)
      return cited.length === 0 ? Effect.void : Effect.asVoid(resolve(cited))
    },
  }
})
export type References = Effect.Success<ReturnType<typeof makeReferences>>
