import { Schema } from "effect"
import { Text } from "../i18n/index.ts"
import {
  inputKey,
  onceKey,
  type TemplateInfo,
  type TemplateInput,
  type TemplateValues,
} from "../plugin/template.ts"
import { type Condition, Conditions } from "./condition.ts"

/** A kind of thing a space can be about, whoever brings it. */
export const SubjectKindInfo = Schema.Struct({
  /** `issues.milestone`: its plugin first. */
  id: Schema.String,
  /** "Milestone" */
  name: Text,
  /** The name of a lucide icon. */
  icon: Schema.String,
})
export type SubjectKindInfo = typeof SubjectKindInfo.Type

/** One of them, as what keeps it names it. */
export const SubjectRef = Schema.Struct({ kind: Schema.String, id: Schema.String })
export type SubjectRef = typeof SubjectRef.Type

/** A milestone, a project, a repository. */
export const Subject = Schema.Struct({
  ...SubjectRef.fields,
  name: Schema.String,
  /** What tells it apart from those of the same name: its project. */
  detail: Schema.NullOr(Schema.String),
  /** Nothing is left to do in it. */
  over: Schema.Boolean,
})
export type Subject = typeof Subject.Type

/** Items of a store: those of which every condition is true. */
export const StoreFilter = Schema.Struct({ store: Schema.String, conditions: Conditions })
export type StoreFilter = typeof StoreFilter.Type

/**
 * The id of a subject that is told by fields of a store: it says them, so what it holds is still
 * known once no item is read of it any more.
 */
export const subjectIdOf = (values: Readonly<Record<string, string>>): string =>
  new URLSearchParams(Object.entries(values).toSorted(([a], [b]) => (a < b ? -1 : 1))).toString()

/** What such an id says: each field is what it was. */
export const conditionsOf = (id: string): ReadonlyArray<Condition> =>
  [...new URLSearchParams(id)].map(([field, value]) => ({
    field,
    operator: "is",
    values: [value],
  }))

/** The plugin of the spaces: what they hold is asked again when it says that it changed. */
export const SPACES = "spaces"

const OF_SPACE = "@space/"
/** The view of what a space holds in a store. Nobody writes it: it changes with the space. */
export const spaceView = (space: string, store: string) =>
  `${OF_SPACE}${encodeURIComponent(space)}/${store}`
/** The space and the store of such a view; `null` for any other. */
export const readSpaceView = (view: string) => {
  if (!view.startsWith(OF_SPACE)) return null
  const [space = "", store = ""] = view.slice(OF_SPACE.length).split("/")
  return { space: decodeURIComponent(space), store }
}

/** What a place knows, and gives to all it shows. */
interface Said {
  /** The space it is. */
  readonly id: string
  /** What its subjects hold. */
  readonly about: ReadonlyArray<StoreFilter>
  /** What I answered once for all it shows, by `inputKey`. */
  readonly answers: Readonly<Record<string, Schema.Json>>
}

/**
 * What a place gives a template for `input`: what it is about when that says one thing, else what I
 * answered once. A view that nobody said is that of what it holds. `null` when nothing says it.
 */
export const fillOf = (input: TemplateInput, { id, about, answers }: Said): Schema.Json | null => {
  if (input.kind === "value") {
    const said = new Set(
      about
        .filter(({ store }) => store === input.store)
        .flatMap(({ conditions }) => conditions)
        .filter(({ field, operator }) => field === input.field && operator === "is")
        .flatMap(({ values }) => values),
    )
    const [only] = said
    if (only !== undefined && said.size === 1) return only
  }
  const key = onceKey(input)
  const answer = key === null ? undefined : answers[key]
  return answer ?? (input.kind === "view" ? spaceView(id, input.store) : null)
}

/**
 * All a template is given in such a place: what was chosen for it, then what the place says. What
 * neither says, and the template needs, is `missing`.
 */
export const filledBy = (
  said: Said,
  { inputs }: Pick<TemplateInfo, "inputs">,
  values: TemplateValues,
) => {
  const given: Record<string, TemplateValues[string]> = {}
  const missing: Array<string> = []
  for (const [name, input] of Object.entries(inputs)) {
    const value = values[name] ?? fillOf(input, said)
    if (value !== null) given[name] = value
    else if (inputKey(input) !== null && !("optional" in input && input.optional === true)) {
      missing.push(name)
    }
  }
  return { given, missing }
}

/** Of `values`, what was chosen for one template alone: what the place says anyway changes with it. */
export const chosenIn = (
  said: Said,
  info: Pick<TemplateInfo, "inputs">,
  values: TemplateValues,
): TemplateValues => {
  const { given } = filledBy(said, info, {})
  return Object.fromEntries(
    Object.entries(values).filter(
      ([name, value]) => JSON.stringify(value) !== JSON.stringify(given[name]),
    ),
  )
}
