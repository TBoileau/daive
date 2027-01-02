import { assert, describe, it } from "vitest"
import { missingIn, type WaitingAsk } from "../plugin/index.ts"
import { conditionsOf, fillOf, type StoreFilter, subjectIdOf } from "./index.ts"

const text = (literal: string) => ({ literal })
const beta: StoreFilter = {
  store: "issues.issues",
  conditions: conditionsOf(subjectIdOf({ project: "Cart & co", milestone: "Beta=1" })),
}

it("says what a subject holds from its id alone, in whatever order it was told", () => {
  assert.deepStrictEqual(beta.conditions, [
    { field: "milestone", operator: "is", values: ["Beta=1"] },
    { field: "project", operator: "is", values: ["Cart & co"] },
  ])
  assert.strictEqual(subjectIdOf({ b: "1", a: "2" }), subjectIdOf({ a: "2", b: "1" }))
})

describe("what a space gives a template", () => {
  const milestone = {
    kind: "value",
    store: "issues.issues",
    field: "milestone",
    label: text("Milestone"),
  } as const
  const user = { kind: "reference", of: "github-user", label: text("Account") } as const

  it("is what it is about, before what I answered", () => {
    const answers = { "value issues.issues milestone": "Launch", "reference github-user": "ada" }
    assert.strictEqual(fillOf(milestone, { about: [beta], answers }), "Beta=1")
    assert.strictEqual(fillOf(milestone, { about: [], answers }), "Launch")
    assert.strictEqual(fillOf(user, { about: [beta], answers }), "ada")
  })

  it("is nothing when several would do, or when it is a choice of the template", () => {
    const either: StoreFilter["conditions"] = [
      { field: "milestone", operator: "is", values: ["Beta", "Launch"] },
    ]
    const launch = { ...beta, conditions: conditionsOf("milestone=Launch") }
    assert.isNull(fillOf(milestone, { about: [beta, launch], answers: {} }))
    const about = [{ store: "issues.issues", conditions: either }]
    assert.isNull(fillOf(milestone, { about, answers: {} }))
    const choice = { kind: "toggle", label: text("Closed too"), initial: false } as const
    assert.isNull(fillOf(choice, { about: [], answers: {} }))
  })
})

describe("an answer", () => {
  const ask: WaitingAsk = {
    ...{ id: "go", text: text("May it?"), many: false, words: true },
    options: [
      { id: "yes", label: text("Yes") },
      { id: "no", label: text("No") },
    ],
  }
  const said = (options: ReadonlyArray<string>, words = "") => ({ go: { options, words } })

  it("is whole once each thing that is asked has what it offers, or words", () => {
    assert.isNull(missingIn([ask], said(["yes"])))
    assert.isNull(missingIn([ask], said([], "Later")))
    assert.strictEqual(missingIn([ask], {}), "go")
    assert.strictEqual(missingIn([ask], said([], " ")), "go")
    assert.strictEqual(missingIn([ask], said(["maybe"])), "go")
    assert.strictEqual(missingIn([ask], said(["yes", "no"])), "go")
    assert.strictEqual(missingIn([{ ...ask, many: true }], said(["yes", "yes"])), "go")
    assert.strictEqual(
      missingIn([ask], { ...said(["yes"]), other: { options: [], words: "" } }),
      "other",
    )
    assert.strictEqual(missingIn([{ ...ask, words: false }], said(["yes"], "but")), "go")
  })
})
