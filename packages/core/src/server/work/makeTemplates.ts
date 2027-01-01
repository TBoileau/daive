import {
  type AnyPlugin,
  Failure,
  inputsOrFailure,
  type TemplateInfo,
  type TemplateValues,
  templatesOf,
  withReplaced,
} from "@daive/sdk/plugin"
import { type Contracts, runnableContract, templateContract } from "@daive/sdk/server"
import { templatesOfKind, templatesOfStore } from "@daive/sdk/work"
import { Effect } from "effect"
import { AutomationsMessages } from "../../shared/automationsMessages.ts"
import type { References } from "./makeReferences.ts"
import type { Stores } from "./makeStores.ts"

/** The catalog: all that can be placed, whoever brings it. */
export const makeTemplates = ({
  contracts,
  stores,
  references,
  plugins,
}: {
  readonly contracts: Contracts["Service"]
  readonly stores: Stores
  readonly references: References
  /** Those that run, and the parts of the core. */
  readonly plugins: () => ReadonlyArray<AnyPlugin>
}) => {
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
    const ofKinds = (yield* contracts.sources(runnableContract)).flatMap((kind) =>
      templatesOfKind(kind, AutomationsMessages.text("runs")),
    )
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
    return withReplaced([...found.values()])
  })

  return {
    all,
    /** All the inputs of a template, once it is known to show something with them. */
    check: Effect.fnUntraced(function* (id: string, values: TemplateValues) {
      const template = (yield* all).find((one) => one.id === id)
      if (template === undefined) return yield* Failure.of(`There is no template "${id}".`)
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
      return checked
    }),
  }
}
export type Templates = ReturnType<typeof makeTemplates>
