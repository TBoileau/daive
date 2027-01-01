import { Effect } from "effect"
import { literal } from "../i18n/index.ts"
import { Failure } from "../plugin/index.ts"
import { jsonSchemaOf, type NamedSchemas } from "../schema/index.ts"
import type {
  ItemRef,
  Reference,
  ReferenceKindInfo,
  Runnable,
  RunnableKindInfo,
} from "../work/index.ts"
import { keptAWhile } from "./asking.ts"
import { Contracts, defineContract } from "./Contracts.ts"

/** A kind of reference: what there is to point at, and what Claude reads of one. */
export interface ReferenceKind extends ReferenceKindInfo {
  readonly all: Effect.Effect<ReadonlyArray<Omit<Reference, "prefix">>, Failure>
  /** The plugin they are of, when Claude reads them as it does with its actions: `issues`. */
  readonly plugin?: string
  /** All there is to know of one, for Claude; `schemas` are those of the project. */
  readonly read: (id: string, schemas: NamedSchemas) => Effect.Effect<string, Failure>
  /** The id a page asks one by, when it is cited by another: a template is given this one. */
  readonly idOf?: (id: string) => Effect.Effect<string, Failure>
  /** The item of a store it is, for a kind of which something may start on one. */
  readonly item?: (id: string) => Effect.Effect<ItemRef, Failure>
}

/** The kinds of the plugins that run, by prefix. */
export const referenceContract = defineContract<ReferenceKind & { readonly id: string }>()(
  "work.reference",
)

/**
 * Lets people and Claude point at what a plugin has, for as long as it runs. Stores and what runs
 * do it by themselves.
 */
export const serveReferences = (kind: ReferenceKind) =>
  Contracts.use((contracts) => contracts.provide(referenceContract, { ...kind, id: kind.prefix }))

/** Someone with an account in a service. */
export interface Person {
  /** What the items of its stores call them. */
  readonly id: string
  /** "Ada Lovelace", when it is not the same. */
  readonly name: string
  /** Where what they do is: a store filtered on them. */
  readonly href: string
}

/** Lets people, Claude and templates name someone of a service: `@github-user/ada`. */
export const servePeople = Effect.fnUntraced(function* ({
  all,
  ...kind
}: ReferenceKindInfo & { readonly all: Effect.Effect<ReadonlyArray<Person>, Failure> }) {
  // Who is there hardly ever changes, and it is asked for at each letter that is typed.
  const people = yield* keptAWhile(
    Effect.map(all, (found) =>
      found.map(({ id, name, href }) => ({
        ...{ id, title: name, href, detail: name === id ? null : literal(id) },
        ...{ state: null, icon: null, tint: null },
      })),
    ),
  )
  yield* serveReferences({
    ...kind,
    all: people,
    read: (id) =>
      people.pipe(
        Effect.flatMap((found) => foundIn(found, id)),
        Effect.map(({ title }) => `${id}${title === id ? "" : `, ${title}`}`),
      ),
  })
})

/** What Claude reads of something that runs: what it is for, and what it takes. */
export const tellRunnable = (kind: RunnableKindInfo, one: Runnable, schemas: NamedSchemas) =>
  [
    `${kind.id} "${one.id}": ${one.name}`,
    one.description,
    ...(one.on.length === 0 ? [] : [`It works on an item of: ${one.on.join(", ")}.`]),
    ...(one.inputs.length === 0
      ? []
      : [
          `What it starts with, as a JSON Schema: ${JSON.stringify(jsonSchemaOf(one.inputs, schemas))}`,
        ]),
    ...(one.outputs.length === 0
      ? []
      : [`What it gives, as a JSON Schema: ${JSON.stringify(jsonSchemaOf(one.outputs, schemas))}`]),
  ]
    .filter((line) => line !== "")
    .join("\n")

/** `id` among `all`, or why there is none. */
export const foundIn = <One extends { readonly id: string }>(
  all: ReadonlyArray<One>,
  id: string,
): Effect.Effect<One, Failure> => {
  const found = all.find((one) => one.id === id)
  return found === undefined
    ? Effect.fail(Failure.of(`Nothing here is called "${id}".`))
    : Effect.succeed(found)
}
