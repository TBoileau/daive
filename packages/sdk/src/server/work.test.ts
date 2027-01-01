import { assert, describe, it } from "@effect/vitest"
import { Effect, Layer, Redacted, Schema, Scope, Stream } from "effect"
import { Rpc, RpcGroup, RpcSerialization } from "effect/rpc"
import { definePlugin, Failure, personal, reads, writes } from "../plugin/index.ts"
import { pluginServices } from "../testing/index.ts"
import { defineStore } from "../work/index.ts"
import { Contracts } from "./Contracts.ts"
import { defineServerPlugin } from "./defineServerPlugin.ts"
import { serveStore, storeContract } from "./work.ts"

const words = (literal: string) => ({ literal })
const Clock = Schema.Struct({ at: Schema.DateTimeUtcFromMillis })

const clocks = definePlugin("clocks", {
  name: words("Clocks"),
  description: words("They tell the time"),
  rpcs: RpcGroup.make(
    Rpc.make("ReadClock", {
      payload: { shift: Schema.NumberFromString },
      success: Clock,
      error: Failure,
    }).pipe(reads("The time.")),
    Rpc.make("BreakClock", { error: Failure }).pipe(writes()),
    Rpc.make("WindClock").pipe(writes()),
    Rpc.make("ReadKey", { success: Schema.Redacted(Schema.String) }).pipe(reads()),
    Rpc.make("Forgotten"),
    Rpc.make("SetPin", { payload: { pin: Schema.String } }).pipe(personal()),
    Rpc.make("Tick", { success: Schema.Number, stream: true }).pipe(reads()),
  ),
})

const started = defineServerPlugin(clocks, () =>
  clocks.rpcs.toLayer({
    ReadClock: ({ shift }) =>
      Effect.succeed({ at: Schema.decodeSync(Schema.DateTimeUtcFromMillis)(shift) }),
    BreakClock: () => Effect.fail(Failure.of("It is broken already.")),
    WindClock: () => Rpc.fork(Effect.die(new Error("The spring broke."))),
    ReadKey: () => Effect.succeed(Redacted.make("tok")),
    Forgotten: () => Effect.void,
    SetPin: () => Effect.void,
    Tick: () => Stream.make(1),
  }),
)
  .start({})
  .pipe(Effect.provide(Layer.mergeAll(pluginServices("clocks"), RpcSerialization.layerNdjson)))

describe("the requests of a plugin", () => {
  it.effect("say what they do, and are made without its page", () =>
    Effect.gen(function* () {
      const { requests } = yield* started
      assert.deepStrictEqual(
        requests.map(({ name, about }) => [name, about.access]),
        [
          ["ReadClock", "read"],
          ["BreakClock", "write"],
          ["WindClock", "write"],
          ["ReadKey", "read"],
        ],
      )
      const [read, broken, wind, key] = requests
      const input = yield* Schema.decodeUnknownEffect(read?.input ?? Schema.Never)({ shift: "12" })
      assert.deepStrictEqual(yield* read?.make(input) ?? Effect.die("gone"), { at: 12 })
      const failure = yield* Effect.flip(broken?.make(undefined) ?? Effect.die("gone"))
      assert.strictEqual(failure.message, "It is broken already.")
      const died = yield* Effect.flip(wind?.make(undefined) ?? Effect.die("gone"))
      assert.strictEqual(died.message, "The spring broke.")
      const kept = yield* Effect.flip(key?.make(undefined) ?? Effect.die("gone"))
      assert.notInclude(kept.message, "tok")
    }),
  )
})

describe("a store", () => {
  it.effect("is served while its plugin runs", () =>
    Effect.gen(function* () {
      const contracts = yield* Contracts
      const scope = yield* Scope.make()
      const store = defineStore<{ readonly id: string; readonly branch: string }>({
        ...{ id: "a.a", name: words("As"), one: words("A"), prefix: "a", icon: "star" },
        ...{ place: "branch", href: "/a" },
        views: [{ id: "all", name: words("All"), conditions: [] }],
        item: ({ id }) => ({ id, title: `The ${id}`, href: `/a/${id}` }),
        fields: [{ name: "id", label: words("Id"), type: "text", read: ({ id }) => id }],
      })
      yield* serveStore(store, {
        items: Effect.succeed([{ id: "x", branch: "fix" }]),
        tell: ({ id }) => Effect.succeed(`All about ${id}`),
        checkout: ({ branch }) => ({ remote: null, branch }),
      }).pipe(Scope.provide(scope))
      const [served] = yield* contracts.sources(storeContract)
      assert.isDefined(served)
      if (served === undefined) return
      assert.deepStrictEqual(yield* served.find("x"), {
        ...{ id: "x", title: "The x", href: "/a/x", values: { id: "x" }, store: "a.a" },
        checkout: { remote: null, branch: "fix" },
      })
      assert.strictEqual(yield* served.tell("x"), "All about x")
      assert.strictEqual(
        (yield* Effect.flip(served.find("y"))).message,
        'Nothing here is called "y".',
      )
      assert.deepStrictEqual(served.views, [
        {
          id: "all",
          name: words("All"),
          conditions: [],
          store: "a.a",
          builtIn: true,
          version: null,
        },
      ])
      yield* Scope.close(scope, yield* Effect.exit(Effect.void))
      assert.isEmpty(yield* contracts.sources(storeContract))
    }).pipe(Effect.provide(Contracts.layer)),
  )
})
