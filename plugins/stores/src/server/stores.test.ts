import { Contracts, storeContract } from "@daive/sdk/server"
import { memoryFiles, pluginServices, recordAutomation } from "@daive/sdk/testing"
import { assert, describe, it } from "@effect/vitest"
import { Effect, Layer } from "effect"
import { RpcTest } from "effect/rpc"
import { TestClock } from "effect/testing"
import type { OwnStore } from "../shared/item.ts"
import { stores } from "../shared/plugin.ts"
import { answers } from "./index.ts"

const contacts: OwnStore = {
  ...{ name: "Contacts", one: "Contact", icon: "users", title: "name" },
  fields: [
    { name: "name", required: true, type: { kind: "text" } },
    { name: "status", required: false, type: { kind: "choice", options: ["lead", "won"] } },
  ],
}
const FILE = "daive/stores/contacts.json"

const setUp = () => {
  const automation = recordAutomation()
  const { files, layer } = memoryFiles()
  return {
    ...automation,
    files,
    act: (name: string, input: object) =>
      Effect.suspend(() => automation.actions.get(name)?.run(input) ?? Effect.die(`no ${name}`)),
    layer: answers().pipe(
      Layer.provideMerge(Layer.merge(automation.layer, layer)),
      Layer.provideMerge(pluginServices("stores")),
    ),
  }
}
const client = RpcTest.makeClient(stores.rpcs)
const served = Contracts.use((contracts) => contracts.sources(storeContract))
const create = { id: null, was: null, store: contacts }

describe("the stores I make", () => {
  it.effect("are acted on by scripts and agents, which are told what happens", () => {
    const { layer, act, events } = setUp()
    return Effect.gen(function* () {
      const ask = yield* client
      const store = yield* ask.SaveStore(create)
      yield* act("add", { store, values: { name: "Ada", status: "lead" } })
      yield* act("change", { store, id: "1", values: { status: "won" } })
      const wrong = yield* Effect.flip(act("change", { store, id: "1", values: { status: "x" } }))
      assert.include(wrong.message, '"status"')
      const unknown = yield* Effect.flip(act("add", { store, values: { name: "B", mail: "b" } }))
      assert.include(unknown.message, 'no field "mail"')
      yield* Effect.flip(act("add", { store, values: {} }))
      const where = [{ field: "status", operator: "is", values: ["won"] }]
      assert.deepStrictEqual(yield* act("list", { store, where }), {
        items: [{ id: "1", title: "Ada", values: { name: "Ada", status: "won" } }],
        total: 1,
      })

      for (const wrongly of [
        { where: [{ field: "status", operator: "is", values: [] }] },
        { where: [{ field: "state", operator: "is", values: ["won"] }] },
      ]) {
        yield* Effect.flip(act("list", { store, ...wrongly }))
      }
      assert.deepInclude(yield* act("list", { store, search: "won ada" }), { total: 1 })
      const kept = yield* ask.ListItems({ store })
      yield* act("change", { store, id: "1", values: { status: "won" } })
      assert.deepStrictEqual(yield* ask.ListItems({ store }), kept)

      const [contract] = yield* served
      assert.strictEqual(contract?.id, "stores.contacts")
      assert.include(yield* contract?.tell("1") ?? Effect.die("It serves no store."), "# Ada")
      yield* act("remove", { store, id: "1" })
      assert.deepStrictEqual(
        events.map(({ event, item }) => [event, item?.id]),
        [
          ["added", "1"],
          ["changed", "1"],
          // It is gone: nothing could be started on it.
          ["removed", undefined],
        ],
      )
      assert.deepInclude(events[1]?.data, { fields: "status", store: "contacts" })
      // A number is never given twice.
      assert.strictEqual(yield* ask.AddItem({ store, values: { name: "Bob" } }), "2")
    }).pipe(Effect.scoped, Effect.provide(layer))
  })

  it.effect("keep every value when their fields change, until it is repaired", () => {
    const { layer } = setUp()
    return Effect.gen(function* () {
      const ask = yield* client
      const store = yield* ask.SaveStore(create)
      for (const name of ["Ada", "Bob"]) {
        yield* ask.AddItem({ store, values: { name, status: "lead" } })
      }
      const was = (yield* ask.ListStores()).stores[0]?.version ?? null
      const fields: OwnStore["fields"] = [
        { name: "fullName", required: true, type: { kind: "text" } },
        { name: "status", required: false, type: { kind: "number" } },
      ]
      yield* ask.SaveStore({ id: store, was, store: { ...contacts, title: "fullName", fields } })
      const [bob] = yield* ask.ListItems({ store })
      assert.deepStrictEqual(bob?.values, { name: "Bob", status: "lead" })
      assert.deepStrictEqual(bob?.leftovers, ["name"])
      assert.deepStrictEqual(
        bob?.problems.map(({ field }) => field),
        ["fullName", "status"],
      )
      assert.strictEqual((yield* ask.ListStores()).stores[0]?.toRepair, 2)

      const repair = { store, item: null, from: "name" }
      yield* Effect.flip(ask.RepairField({ ...repair, to: "status" }))
      assert.strictEqual(yield* ask.RepairField({ ...repair, to: "fullName" }), 2)
      const values = { status: 3 }
      yield* Effect.flip(ask.ChangeItem({ store, id: "2", was: 1, values }))
      yield* ask.ChangeItem({ store, id: "2", was: 2, values })
      const [mended] = yield* ask.ListItems({ store })
      assert.deepInclude(mended, {
        ...{ title: "Bob", values: { fullName: "Bob", status: 3 }, problems: [], leftovers: [] },
      })
    }).pipe(Effect.scoped, Effect.provide(layer))
  })

  it.effect("come and go with their files, and their items with them", () => {
    const { layer, files } = setUp()
    return Effect.gen(function* () {
      const ask = yield* client
      const wait = TestClock.adjust("3 seconds")
      const names = Effect.flatMap(served, (all) => Effect.forEach(all, ({ info }) => info)).pipe(
        Effect.map((all) => all.map(({ name }) => ("literal" in name ? name.literal : ""))),
      )
      assert.isEmpty(yield* names)
      files.set(FILE, JSON.stringify(contacts))
      yield* wait
      assert.deepStrictEqual(yield* names, ["Contacts"])
      yield* ask.AddItem({ store: "contacts", values: { name: "Ada" } })
      files.set(FILE, JSON.stringify({ ...contacts, name: "People" }))
      yield* wait
      assert.deepStrictEqual(yield* names, ["People"])

      files.set(FILE, "{")
      yield* wait
      assert.isEmpty(yield* names)
      assert.include((yield* ask.ListStores()).problems[0]?.file, "contacts.json")
      files.set(FILE, JSON.stringify(contacts))
      assert.lengthOf(yield* ask.ListItems({ store: "contacts" }), 1)
    }).pipe(Effect.scoped, Effect.provide(layer))
  })

  it.effect("are removed with the number of items that was said", () => {
    const { layer, files } = setUp()
    return Effect.gen(function* () {
      const ask = yield* client
      const id = yield* ask.SaveStore(create)
      yield* ask.AddItem({ store: id, values: { name: "Ada" } })
      yield* Effect.flip(ask.RemoveStore({ id, items: 0 }))
      yield* ask.RemoveStore({ id, items: 1 })
      assert.isFalse(files.has(FILE))
      assert.isEmpty(yield* served)
      yield* ask.SaveStore(create)
      assert.isEmpty(yield* ask.ListItems({ store: id }))
    }).pipe(Effect.scoped, Effect.provide(layer))
  })

  it.effect("leave the items of one whose file is gone to it", () => {
    const { layer, files } = setUp()
    return Effect.gen(function* () {
      const ask = yield* client
      yield* ask.SaveStore(create)
      yield* ask.AddItem({ store: "contacts", values: { name: "Ada" } })
      files.delete(FILE)
      assert.strictEqual(yield* ask.SaveStore(create), "contacts-2")
      assert.isEmpty(yield* ask.ListItems({ store: "contacts-2" }))
      yield* Effect.flip(ask.RemoveStore({ id: "../contacts", items: 0 }))
    }).pipe(Effect.scoped, Effect.provide(layer))
  })

  it.effect("are not saved over what someone else wrote", () => {
    const { layer, files } = setUp()
    return Effect.gen(function* () {
      const ask = yield* client
      const id = yield* ask.SaveStore(create)
      const was = files.get(FILE) ?? null
      files.set(FILE, JSON.stringify({ ...contacts, name: "Theirs" }))
      yield* Effect.flip(ask.SaveStore({ id, was, store: contacts }))
      yield* Effect.flip(ask.SaveStore({ ...create, store: { ...contacts, title: "nope" } }))
      assert.include(files.get(FILE), "Theirs")
    }).pipe(Effect.scoped, Effect.provide(layer))
  })
})
