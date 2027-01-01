import { Option, Schema } from "effect"
import { assert, describe, it } from "vitest"
import {
  type Condition,
  defineStore,
  fieldsOf,
  isSameRepository,
  itemsIn,
  placeIn,
  suggestedFilter,
  WorkspaceRule,
  withoutCredentials,
} from "./index.ts"

interface Ticket {
  readonly id: string
  readonly title: string
  readonly points: number | null
  readonly labels: ReadonlyArray<string>
  readonly at: number
  readonly urgent: boolean
}
const text = (literal: string) => ({ literal })
const NOW = Date.UTC(2026, 0, 31)
const DAY = 24 * 60 * 60 * 1000

const store = defineStore<Ticket>({
  ...{ id: "tickets.tickets", name: text("Tickets"), one: text("Ticket"), prefix: "ticket" },
  ...{ icon: "ticket", place: "isolated", href: "/tickets", views: [], belongs: ["labels"] },
  item: ({ id, title }) => ({ id, title, href: `/tickets/${id}` }),
  fields: [
    { name: "title", label: text("Title"), type: "text", read: ({ title }) => title },
    { name: "points", label: text("Points"), type: "number", read: ({ points }) => points },
    { name: "labels", label: text("Labels"), type: "choice", read: ({ labels }) => labels },
    { name: "at", label: text("Created"), type: "date", read: ({ at }) => at },
    { name: "urgent", label: text("Urgent"), type: "boolean", read: ({ urgent }) => urgent },
  ],
})
const TICKETS: ReadonlyArray<Ticket> = [
  { id: "1", title: "Cart loses", points: 3, labels: ["Bug", "web"], at: NOW - DAY, urgent: true },
  { id: "2", title: "Dark mode", points: null, labels: [], at: NOW - 30 * DAY, urgent: false },
]
const found = (...conditions: ReadonlyArray<Condition>) =>
  itemsIn(store, TICKETS, conditions, NOW)
    .map(({ id }) => id)
    .join()
const on = (
  field: string,
  operator: Condition["operator"],
  ...values: ReadonlyArray<string>
): Condition => ({ field, operator, values })

describe("the conditions of a view", () => {
  it("compare each kind of field", () => {
    assert.strictEqual(found(), "1,2")
    assert.strictEqual(found(on("title", "contains", "CART")), "1")
    assert.strictEqual(found(on("title", "notContains", "cart")), "2")
    assert.strictEqual(found(on("points", "is", "3.0")), "1")
    assert.strictEqual(found(on("points", "over", "2")), "1")
    assert.strictEqual(found(on("points", "under", "5")), "1")
    assert.strictEqual(found(on("points", "empty")), "2")
    assert.strictEqual(found(on("labels", "is", "Bug", "other")), "1")
    assert.strictEqual(found(on("labels", "is", "bug")), "")
    assert.strictEqual(found(on("labels", "isNot", "Bug")), "2")
    assert.strictEqual(found(on("labels", "notEmpty")), "1")
    assert.strictEqual(found(on("at", "within", "7")), "1")
    assert.strictEqual(found(on("at", "before", "7")), "2")
    assert.strictEqual(found(on("urgent", "is", "false")), "2")
  })

  it("must all be true, those being written aside", () => {
    assert.strictEqual(found(on("labels", "is", "Bug"), on("urgent", "is", "false")), "")
    assert.strictEqual(found(on("labels", "is"), on("title", "contains", " ")), "1,2")
  })

  it("take nothing on a field that is gone, whatever they say of it", () => {
    assert.strictEqual(found(on("team", "isNot", "core")), "")
  })

  it("offer what the items hold", () => {
    const labels = fieldsOf(store, TICKETS).find(({ name }) => name === "labels")
    assert.deepStrictEqual(
      labels?.options?.map(({ value }) => value),
      ["Bug", "web"],
    )
  })
})

describe("a workspace", () => {
  it("is offered a rule from what says where an item belongs", () => {
    const suggest = (labels: ReadonlyArray<string>) =>
      suggestedFilter({ id: store.id, belongs: ["team", "labels"] }, { values: { labels } })
    assert.deepStrictEqual(suggest(["web"]), {
      type: "filter",
      store: store.id,
      conditions: [on("labels", "is", "web")],
    })
    assert.isNull(suggest([]))
    const two = suggest(["web", "@me", "bug"])
    assert.lengthOf(two?.type === "filter" ? two.conditions : [], 2)
  })

  it("knows its repository by HTTPS and by SSH", () => {
    const same = [
      ["https://github.com/Acme/api.git", "git@github.com:acme/api"],
      ["ssh://git@ssh.github.com:443/acme/api.git", "https://github.com/acme/api/"],
      ["https://user@github.com/acme/api", "git@github.com:acme/api.git"],
      ["git@github-work:acme/api.git", "https://github.com/acme/api"],
      ["git@github.com-work:acme/api.git", "https://github.com/acme/api"],
      ["https://dev.azure.com/acme/_git/api", "git@ssh.dev.azure.com:v3/acme/api/api"],
      ["https://me:p@ss@github.com/acme/api", "git@github.com:acme/api"],
      ["https://dev.azure.com/acme/web/_git/api", "git@ssh.dev.azure.com:v3/acme/web/api"],
      ["/srv/git/acme/api.git", "https://github.com/acme/api"],
    ] as const
    for (const [a, b] of same) assert.isTrue(isSameRepository(a, b), `${a} ${b}`)
    const others = [
      ["https://github.com/acme/api", "https://gitlab.com/acme/api"],
      ["https://github.com/acme/api", "https://github.com/acme/api-docs"],
      ["https://github.com/acme/api", ""],
      ["/api.git", "https://github.com/acme/api"],
    ] as const
    for (const [a, b] of others) assert.isFalse(isSameRepository(a, b), `${a} ${b}`)
  })

  it("keeps no rule that takes everything", () => {
    const read = Schema.decodeUnknownOption(WorkspaceRule)
    const rule = (...conditions: ReadonlyArray<Condition>) => ({
      ...{ type: "filter", store: "a", conditions },
    })
    assert.isTrue(Option.isNone(read(rule())))
    assert.isTrue(Option.isNone(read(rule(on("labels", "is", "x"), on("title", "is")))))
    assert.isTrue(Option.isSome(read(rule(on("labels", "is", "x")))))
  })

  it("shows its address without what git signs in with", () => {
    assert.strictEqual(
      withoutCredentials("https://oauth2:a@b@github.com/acme/api"),
      "https://github.com/acme/api",
    )
    assert.strictEqual(withoutCredentials("git@github.com:acme/api"), "git@github.com:acme/api")
  })

  it("has the places it can", () => {
    const repository = { kind: "repository" } as const
    assert.strictEqual(placeIn("branch", repository, "fix"), "branch")
    assert.strictEqual(placeIn("branch", repository, null), "isolated")
    assert.strictEqual(placeIn("isolated", { kind: "folder" }, null), "folder")
    assert.strictEqual(placeIn("none", repository, null), "none")
    assert.strictEqual(placeIn("folder", null, null), "none")
  })
})
