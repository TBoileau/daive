import { Failure } from "@daive/sdk/plugin"
import { type Contracts, type ReferenceKind, referenceContract } from "@daive/sdk/server"
import { PREFIX } from "@daive/sdk/work"
import { Effect, Stream } from "effect"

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

/** What can be pointed at, whichever plugin has it. */
export const makeReferences = Effect.fn("makeReferences")(function* (
  contracts: Contracts["Service"],
) {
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

  return {
    kinds: Effect.map(read, ({ kinds }) => [...kinds.values()]),
    kind: Effect.fnUntraced(function* (prefix: string) {
      const found = (yield* read).kinds.get(prefix)
      return found ?? (yield* Failure.of(`Nothing is cited by "@${prefix}/".`))
    }),
  }
})
export type References = Effect.Success<ReturnType<typeof makeReferences>>
