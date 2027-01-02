import { assert, it } from "@effect/vitest"
import { Effect } from "effect"
import { Failure } from "../plugin/index.ts"
import {
  Contracts,
  referenceContract,
  servePeople,
  serveSubjects,
  subjectContract,
} from "./index.ts"

interface Card {
  readonly board: string | null
  readonly done: boolean
  readonly closed?: boolean
}
const text = (literal: string) => ({ literal })

it.effect("are made of what items share, and over when nothing is left in them", () =>
  Effect.gen(function* () {
    const cards: ReadonlyArray<Card> = [
      { board: "Beta", done: true },
      { board: "Beta", done: false },
      { board: "Alpha", done: true },
      { board: "Closed", done: false, closed: true },
      { board: "Closed", done: false },
      { board: "Beta", done: true },
      { board: null, done: false },
    ]
    yield* serveSubjects<Card>(
      {
        id: "cards.cards",
        fields: [
          { name: "board", label: text("Board"), type: "choice", read: ({ board }) => board },
        ],
      },
      {
        ...{ id: "cards.board", name: text("Board"), icon: "box", items: Effect.succeed(cards) },
        by: [["board"]],
        isClosed: ({ closed }) => closed === true,
        isOver: ({ done }) => done,
      },
    )
    const [kind] = yield* Contracts.use((contracts) => contracts.sources(subjectContract))
    const all = yield* kind?.all ?? Effect.succeed([])
    assert.deepStrictEqual(
      all.map(({ name, over }) => [name, over]),
      [
        ["Alpha", true],
        ["Beta", false],
        ["Closed", true],
      ],
    )
    assert.deepStrictEqual(kind?.holds(all[1]?.id ?? ""), [
      {
        store: "cards.cards",
        conditions: [{ field: "board", operator: "is", values: ["Beta"] }],
      },
    ])
    for (const id of ["", "Beta", "board=", "done=true", "board=Beta&done=true"]) {
      assert.deepStrictEqual(kind?.holds(id), [], id)
    }
  }).pipe(Effect.scoped, Effect.provide(Contracts.layer)),
)

it.effect("are people of a service too, asked for once, and again when it did not answer", () =>
  Effect.gen(function* () {
    let asked = 0
    yield* servePeople({
      ...{ prefix: "acme-user", name: text("User"), icon: "user" },
      all: Effect.suspend(() => {
        asked += 1
        return asked === 1
          ? Effect.fail(Failure.of("Down"))
          : Effect.succeed([{ id: "ada", name: "Ada Lovelace", href: "/issues" }])
      }),
    })
    const [kind] = yield* Contracts.use((contracts) => contracts.sources(referenceContract))
    yield* Effect.flip(kind?.all ?? Effect.die("none"))
    yield* kind?.all ?? Effect.die("none")
    assert.strictEqual(yield* kind?.read("ada", {}) ?? Effect.die("none"), "ada, Ada Lovelace")
    assert.strictEqual(asked, 2)
  }).pipe(Effect.scoped, Effect.provide(Contracts.layer)),
)
