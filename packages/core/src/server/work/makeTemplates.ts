import {
  type AnyPlugin,
  canTakePlace,
  Failure,
  inputsOrFailure,
  type TemplateInfo,
  type TemplateValues,
  templatesOf,
  withReplaced,
} from "@daive/sdk/plugin"
import { type Contracts, Documents, runnableContract, templateContract } from "@daive/sdk/server"
import { templatesOfKind, templatesOfStore } from "@daive/sdk/work"
import { Effect, Schema } from "effect"
import { templatesOfRuns } from "../../shared/automations.ts"
import { AutomationsMessages } from "../../shared/automationsMessages.ts"
import type { References } from "./makeReferences.ts"
import type { Stores } from "./makeStores.ts"

/** The catalog: all that can be placed, whoever brings it. */
export const makeTemplates = Effect.fn("makeTemplates")(function* ({
  contracts,
  stores,
  references,
  plugins,
  publish,
}: {
  readonly contracts: Contracts["Service"]
  readonly stores: Stores
  readonly references: References
  /** Those that run, and the parts of the core. */
  readonly plugins: () => ReadonlyArray<AnyPlugin>
  readonly publish: Effect.Effect<void>
}) {
  /** The one I want in the place of another, by the id of the other; itself to have it back. */
  const chosen = yield* (yield* Documents).open(
    "templates",
    Schema.Record(Schema.String, Schema.String),
    {},
  )
  const all = Effect.gen(function* () {
    const running = plugins()
    const names = new Map(running.map(({ id, name }) => [id, name]))
    const written = yield* Effect.forEach(
      yield* contracts.sources(templateContract),
      (source) => source.all,
    )
    const ofStores = (yield* stores.all).flatMap((store) =>
      templatesOfStore(store, names.get(store.id.split(".")[0] ?? "") ?? store.name),
    )
    const ofKinds = (yield* contracts.sources(runnableContract)).flatMap((kind) => [
      ...templatesOfKind(kind, AutomationsMessages.text("runs")),
      ...templatesOfRuns(kind),
    ])
    const found = new Map<string, TemplateInfo>()
    for (const one of [
      ...running.flatMap(templatesOf),
      ...ofStores,
      ...ofKinds,
      ...written.flat(),
    ]) {
      // The first that has an id keeps it: a file cannot take the one of a plugin.
      if (!found.has(one.id)) found.set(one.id, one)
    }
    return withReplaced([...found.values()], yield* chosen.get)
  })
  const find = Effect.fnUntraced(function* (id: string) {
    const template = (yield* all).find((one) => one.id === id)
    return template ?? (yield* Failure.of(`There is no template "${id}".`))
  })

  return {
    all,
    /** A template and all its inputs, once it is known to show something with them. */
    check: Effect.fnUntraced(function* (id: string, values: TemplateValues) {
      const template = yield* find(id)
      // A place leaves out what it does not know; who writes it is told.
      const unknown = Object.keys(values).find((name) => !Object.hasOwn(template.inputs, name))
      if (unknown !== undefined) {
        const names = Object.keys(template.inputs).join(", ") || "nothing"
        return yield* Failure.of(`"${id}" does not take "${unknown}". It takes: ${names}.`)
      }
      const read = yield* Effect.fromResult(inputsOrFailure(template.inputs, values))
      const checked: Record<string, TemplateValues[string]> = { ...read }
      for (const [name, input] of Object.entries(template.inputs)) {
        const value = read[name]
        if (typeof value !== "string") continue
        if (input.kind === "reference") checked[name] = yield* references.idOf(input.of, value)
        if (input.kind === "view") {
          yield* stores.view(input.store, value)
        }
        if (input.kind === "value") {
          const { items } = yield* stores.items(input.store, [], Number.POSITIVE_INFINITY)
          const isHeld = items.some(({ values }) => [values[input.field]].flat().includes(value))
          if (!isHeld) {
            return yield* Failure.of(`No item of ${input.store} has "${value}" as ${input.field}.`)
          }
        }
      }
      return { template, inputs: checked as TemplateValues }
    }),
    /** Shows `by` wherever `id` was placed, or `id` again when it is itself. */
    replace: Effect.fnUntraced(function* (id: string, by: string) {
      const other = yield* find(by)
      if (!canTakePlace(other, yield* find(id))) {
        return yield* Failure.of(
          `"${by}" asks for more than what "${id}" is given, or does not go everywhere it does.`,
        )
      }
      const everyone = yield* all
      yield* chosen.update(({ [id]: _, ...others }) => {
        // The other way round, each would be shown in the place of the other.
        const kept = Object.fromEntries(
          Object.entries(others).filter(([one, shown]) => !(one === by && shown === id)),
        )
        if (by !== id) return { ...kept, [id]: by }
        // It is back once I choose nothing, unless another one says it does better.
        const isBack =
          withReplaced(everyone, kept).find((one) => one.id === id)?.replacedBy === null
        return isBack ? kept : { ...kept, [id]: id }
      })
      yield* publish
    }),
  }
})
export type Templates = Effect.Success<ReturnType<typeof makeTemplates>>
