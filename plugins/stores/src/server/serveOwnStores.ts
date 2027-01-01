import { Changes, Contracts, serveStore } from "@daive/sdk/server"
import { Effect, Exit, Schedule, Scope, Semaphore } from "effect"
import type { Item } from "../shared/item.ts"
import { storeOf } from "../shared/store.ts"
import type { OwnStores } from "./makeOwnStores.ts"

/** On one line: no title passes for what Daive says. */
const inLine = (text: string) => text.replace(/\s+/g, " ").trim()

/** All there is to know of an item, for Claude. */
export const whole = (
  store: string,
  name: string,
  { id, title, values, problems, leftovers }: Item,
) =>
  [
    `# ${inLine(title)}`,
    `Item ${id} of ${inLine(name)}. For the actions on stores: store ${store}, id ${id}.`,
    `\`\`\`json\n${JSON.stringify(values, null, 2)}\n\`\`\``,
    ...(problems.length === 0
      ? []
      : [
          `These fields no longer fit their store: ${problems.map(({ field }) => field).join(", ")}.`,
        ]),
    ...(leftovers.length === 0 ? [] : [`The store has no field for: ${leftovers.join(", ")}.`]),
  ].join("\n\n")

/**
 * Opens each store to the rest of Daive for as long as its file is there. Gives what looks at the
 * files again now. They are looked at from time to time too: others write them, and the project
 * only tells the pages.
 */
export const serveOwnStores = Effect.fn("serveOwnStores")(function* (own: OwnStores) {
  const changes = yield* Changes
  const contracts = yield* Contracts
  const whileRunning = yield* Effect.scope
  const turn = yield* Semaphore.make(1)
  const served = new Map<string, { readonly version: string; readonly scope: Scope.Closeable }>()

  const follow = Effect.gen(function* () {
    const { found } = yield* own.files
    let moved = false
    for (const { id, version, value } of found) {
      const before = served.get(id)
      if (before?.version === version) continue
      moved = true
      const scope = yield* Scope.fork(whileRunning)
      yield* serveStore(storeOf(id, value), {
        items: Effect.orElseSucceed(own.items(id), (): ReadonlyArray<Item> => []),
        tell: (item) => Effect.succeed(whole(id, value.name, item)),
      }).pipe(Scope.provide(scope), Effect.provideService(Contracts, contracts))
      served.set(id, { version, scope })
      // After: it is never away while it changes.
      if (before !== undefined) yield* Scope.close(before.scope, Exit.void)
    }
    for (const [id, { scope }] of [...served]) {
      if (found.some((one) => one.id === id)) continue
      moved = true
      served.delete(id)
      yield* Scope.close(scope, Exit.void)
    }
    // The pages asked as soon as the file changed: what they asked of the store itself came too early.
    if (moved) yield* changes.publish
  }).pipe(Effect.uninterruptible, turn.withPermit)

  yield* follow
  yield* follow.pipe(Effect.delay("2 seconds"), Effect.repeat(Schedule.forever), Effect.forkScoped)
  return follow
})
