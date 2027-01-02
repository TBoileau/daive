import { Effect } from "effect"
import { assert, it } from "vitest"
import type { QuotaWindow } from "../../shared/quotas.ts"
import { makeSpending } from "./makeSpending.ts"

it("shares what the limit went up by, by what each cost, and starts again with a new window", () =>
  Effect.gen(function* () {
    let now: { used: number; resetsAt: number; readAt: number } = {
      ...{ used: 10, resetsAt: 1_000_000, readAt: 1 },
    }
    const spent: Array<readonly [string, number, number | null]> = []
    const spending = yield* makeSpending({
      quotas: Effect.sync(() => ({
        windows: [
          { kind: "session", model: null, used: now.used, resetsAt: now.resetsAt },
        ] satisfies ReadonlyArray<QuotaWindow>,
        readAt: now.readAt,
      })),
      add: (...one) => Effect.sync(() => void spent.push(one)),
    })
    yield* spending.settle
    assert.deepStrictEqual(spent, [])

    yield* spending.charge("a", 3)
    yield* spending.charge("b", 1)
    yield* spending.charge(null, 4)
    // The same read says nothing new.
    yield* spending.settle
    assert.deepStrictEqual(spent, [])
    now = { used: 18, resetsAt: 1_000_200, readAt: 2 }
    yield* spending.settle
    assert.deepStrictEqual(spent.splice(0), [
      ["a", 3, 1_000_200],
      ["b", 1, 1_000_200],
    ])

    yield* spending.charge("a", 1)
    now = { used: 2, resetsAt: 9_000_000, readAt: 3 }
    yield* spending.settle
    assert.deepStrictEqual(spent, [["a", 2, 9_000_000]])
  }).pipe(Effect.scoped, Effect.runPromise))
