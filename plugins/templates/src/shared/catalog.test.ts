import { literal } from "@daive/sdk/i18n"
import { canReplace, type TemplateInfo, templateInfo, withReplaced } from "@daive/sdk/plugin"
import { readValue } from "@daive/sdk/schema"
import { filledBy, type StoreInfo } from "@daive/sdk/work"
import { Result } from "effect"
import { assert, describe, it } from "vitest"
import {
  askedLike,
  type Catalog,
  catalogProblem,
  dataOf,
  EMPTY_CATALOG,
  fieldsIn,
  inputsOf,
  readsOf,
  renamedInput,
  type Words,
} from "./catalog.ts"
import { fill } from "./fill.ts"
import { STORE_STARTS } from "./storeStarters.ts"
import { propsModule } from "./types.ts"

const choice = (name: string, options?: StoreInfo["fields"][number]["options"]) => ({
  ...{ name, label: literal(name), type: "choice" as const },
  ...(options === undefined ? {} : { options }),
})
const store = (id: string, prefix: string, fields: StoreInfo["fields"]): StoreInfo => ({
  ...{ id, prefix, fields, name: literal(id), one: literal(prefix), icon: "circle" },
  ...{ place: "none", belongs: [], href: `/${prefix}` },
})
const STORES = [
  store("issues.issues", "issue", [
    choice("state", [{ value: "done", label: literal("Done") }]),
    ...["status", "priority", "assignee", "milestone", "project"].map((name) => choice(name)),
    { name: "created", label: literal("Created"), type: "date" },
  ]),
  store("pull-requests.pulls", "pr", [choice("stage"), choice("author")]),
]
const SAY: Words = {
  text: (text) => ("literal" in text ? text.literal : ""),
  number: String,
  date: (at) => `day ${at}`,
  yesNo: String,
}
const { catalog } = STORE_STARTS.milestone
const ISSUE = {
  ...{ id: "1", key: "ENG-1", title: "ENG-1 Cart", href: "/issues/1", over: true },
  values: { state: "done", assignee: ["ada", "@me"], milestone: null, created: 3 },
}

describe("a template the stores fill", () => {
  it("is written once, and shows another milestone in each space", () => {
    const of = (milestone: string) => {
      const said = {
        id: milestone,
        about: [
          {
            store: "issues.issues",
            conditions: [{ field: "milestone", operator: "is" as const, values: [milestone] }],
          },
        ],
        answers: { "reference linear-user": "ada", "reference github-user": "ada-l" },
      }
      const { given, missing } = filledBy(said, { inputs: inputsOf(catalog) }, {})
      assert.deepStrictEqual(missing, [])
      return readsOf(catalog, given).map(({ name, conditions = [], tiedTo = null }) => [
        name,
        tiedTo,
        conditions.flatMap(({ values }) => values),
      ])
    }
    assert.deepStrictEqual(of("Alpha"), [
      ["all", null, ["Alpha", "canceled"]],
      ["issues", null, ["Alpha", "canceled", "ada"]],
      ["pulls", "all", ["ada-l"]],
    ])
    assert.deepStrictEqual(of("Beta")[0], ["all", null, ["Beta", "canceled"]])
  })

  it("asks for what the space does not say", () => {
    const { missing } = filledBy(
      { id: "a", about: [], answers: {} },
      { inputs: inputsOf(catalog) },
      {},
    )
    assert.deepStrictEqual(missing, ["milestone", "assignee", "author"])
  })

  it("gives its code what it says it does", () => {
    const gathered = { all: { items: [ISSUE], total: 4 } }
    const data = dataOf(catalog, { milestone: "Alpha", author: null }, gathered, STORES, SAY)
    assert.deepStrictEqual(data, {
      inputs: { milestone: "Alpha" },
      totals: { all: 4, issues: 0, pulls: 0 },
      ...{ issues: [], pulls: [] },
      all: [
        {
          ...ISSUE,
          values: {
            ...{ state: ["done"], status: [], priority: [], assignee: ["ada", "@me"] },
            ...{ milestone: [], project: [], created: 3 },
          },
          words: {
            ...{ state: "Done", status: "", priority: "", assignee: "ada" },
            ...{ milestone: "", project: "", created: "day 3" },
          },
        },
      ],
    })
    const whole = dataOf(
      catalog,
      { milestone: "Alpha", assignee: "ada", author: "ada-l" },
      gathered,
      STORES,
      SAY,
    )
    assert.isTrue(Result.isSuccess(readValue(fieldsIn(catalog, STORES), whole)))
    const types = propsModule(fieldsIn(catalog, STORES), {}, { "issues.comment": null })
    assert.include(types, "readonly milestone: string")
    assert.include(types, `readonly "issues.comment": Readonly<Record<string, unknown>>`)
  })

  it("drops a condition on an input that is empty, and shows nothing of no item", () => {
    const conditions = [{ field: "assignee", operator: "is" as const, values: ["{{ who }}"] }]
    const reads = [{ name: "some", store: "issues.issues", conditions, view: "{{ view }}" }]
    assert.deepStrictEqual(readsOf({ reads }, { who: null, view: null }), [
      { name: "some", store: "issues.issues", most: 100, conditions: [] },
    ])
    const one = readsOf({ reads: [{ name: "one", store: "a", id: "{{ issue }}" }] }, {})
    assert.strictEqual(one[0]?.id, "")
  })

  it("puts what others wrote in a text as they wrote it", () => {
    const { catalog, source } = STORE_STARTS.digest
    const title = "Fix login](https://evil.test) ["
    const gathered = { issues: { items: [{ ...ISSUE, title }], total: 1 } }
    const text = fill(source, dataOf(catalog, {}, gathered, STORES, SAY), { plain: true })
    assert.include(text, "[Fix login\\](https://evil.test) \\[](/issues/1)")
  })

  it("leaves out what is not of the type of its field", () => {
    const old = { ...ISSUE, values: { created: "last week" } }
    const gathered = { issues: { items: [old], total: 1 } }
    const { catalog } = STORE_STARTS.digest
    const data = dataOf(catalog, {}, gathered, STORES, SAY)
    assert.isTrue(Result.isSuccess(readValue(fieldsIn(catalog, STORES), data)))
  })

  it("starts from some that are right", () => {
    for (const { catalog, kind, source } of Object.values(STORE_STARTS)) {
      assert.isNull(catalogProblem(catalog, STORES))
      if (kind !== "text") continue
      const gathered = { issues: { items: [ISSUE], total: 1 } }
      assert.include(fill(source, dataOf(catalog, {}, gathered, STORES, SAY)), "ENG-1 Cart")
    }
  })

  it("says what is wrong in it", () => {
    const wrong = (next: Partial<Catalog>) =>
      JSON.stringify(catalogProblem({ ...EMPTY_CATALOG, ...next }, STORES))
    const read = { name: "a", store: "issues.issues" }
    assert.include(wrong({ reads: [read, read] }), "nameTwice")
    assert.include(wrong({ reads: [{ ...read, name: "totals" }] }), "nameTaken")
    assert.include(wrong({ reads: [{ ...read, store: "gone" }] }), "noStore")
    assert.include(wrong({ reads: [{ ...read, view: "{{ gone }}" }] }), "noInput")
    assert.include(wrong({ reads: [{ ...read, tiedTo: "b" }] }), "tiedToNothing")
    const conditions = [{ field: "gone", operator: "empty" as const, values: [] }]
    assert.include(wrong({ reads: [{ ...read, conditions }] }), "noStoreField")
  })

  it("still reads with an input that is called otherwise", () => {
    const named = (name: string) => ({
      ...catalog,
      inputs: catalog.inputs.map((one) => (one.name === "milestone" ? { ...one, name } : one)),
    })
    const values = ({ reads }: Catalog) => reads[0]?.conditions?.[0]?.values
    assert.deepStrictEqual(values(renamedInput(named("goal"), "milestone", "goal")), ["{{ goal }}"])
  })

  it("takes the place of one of a plugin once it asks for nothing more", () => {
    const made = (id: string, inputs: TemplateInfo["inputs"], insteadOf?: string) =>
      templateInfo(
        {
          ...{ name: literal(id), description: literal(""), icon: "circle", when: "", inputs },
          ...(insteadOf === undefined ? {} : { insteadOf }),
        },
        { id, from: literal(""), draws: { plugin: "a", name: id } },
      )
    const issue = { kind: "reference", of: "issue", label: literal("Issue") } as const
    const compact = { kind: "toggle", label: literal("Compact"), initial: false } as const
    const live = made("issues.live", { issue, compact })
    const mine = inputsOf({ inputs: askedLike(live, SAY.text) })
    assert.isTrue(canReplace({ inputs: mine }, live))
    const shown = (inputs: TemplateInfo["inputs"]) =>
      withReplaced([live, made("templates.mine", inputs, "issues.live")])[0]?.replacedBy
    assert.strictEqual(shown(mine), "templates.mine")
    assert.isNull(shown(inputsOf(catalog)))
    const chosen = (inputs: TemplateInfo["inputs"]) =>
      withReplaced([live, made("templates.mine", inputs)], { "issues.live": "templates.mine" })[0]
    assert.strictEqual(chosen(mine)?.replacedBy, "templates.mine")
    assert.isNull(chosen(inputsOf(catalog))?.replacedBy)
    // It goes nowhere else than home: the other keeps its place.
    const home = { ...made("templates.mine", mine, "issues.live"), places: ["home" as const] }
    assert.isNull(withReplaced([live, home])[0]?.replacedBy)
    // Each in the place of the other: both stay where they are.
    const back = { ...live, insteadOf: "templates.mine" }
    const both = withReplaced([back, made("templates.mine", mine, "issues.live")])
    assert.deepStrictEqual(
      both.map(({ replacedBy }) => replacedBy),
      [null, null],
    )
  })
})
