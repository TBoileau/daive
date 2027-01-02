import type { Text as UiText } from "@daive/ui/i18n"
import { Result, Schema } from "effect"
import { Text } from "../i18n/index.ts"
import { DrawnContent } from "./content.ts"
import { Failure } from "./Failure.ts"
import {
  accepts,
  ChoiceSetting,
  initialOf,
  ListSetting,
  NumberSetting,
  type Setting,
  TextSetting,
  ToggleSetting,
  type ValueOf,
} from "./settings.ts"

/** Where a template is shown. There is one kind of template, not one for each. */
export const TemplatePlace = Schema.Literals(["page", "session", "home", "space"])
export type TemplatePlace = typeof TemplatePlace.Type

const asked = {
  label: Text,
  help: Schema.optionalKey(Text),
  /** It shows something without it. */
  optional: Schema.optionalKey(Schema.Boolean),
  /**
   * The same for all that one space shows, such as my account of a service: it is asked once there,
   * when the space does not say it already.
   */
  once: Schema.optionalKey(Schema.Boolean),
}

/** One of the things people cite: an issue, a run, a session. It is given by its id. */
const ReferenceInput = Schema.Struct({
  ...asked,
  kind: Schema.Literal("reference"),
  /** What it is cited by: `issue`. */
  of: Schema.String,
})
/** A view of a store: which of its items. */
const ViewInput = Schema.Struct({
  ...asked,
  kind: Schema.Literal("view"),
  store: Schema.String,
})
/** What items of a store hold in one of its fields: a milestone, a project. */
const ValueInput = Schema.Struct({
  ...asked,
  kind: Schema.Literal("value"),
  store: Schema.String,
  field: Schema.String,
})

/** Plain data, that only what places the template gives: nobody types it. */
const ContentInput = Schema.Struct({
  label: Text,
  help: Schema.optionalKey(Text),
  kind: Schema.Literal("content"),
})

/** What a template asks for: something of Daive, or a choice like those of the settings. */
export const TemplateInput = Schema.Union([
  ReferenceInput,
  ViewInput,
  ValueInput,
  ContentInput,
  ToggleSetting,
  NumberSetting,
  TextSetting,
  ChoiceSetting,
  ListSetting,
])
export type TemplateInput = typeof TemplateInput.Type
type OfDaive = Exclude<TemplateInput, Setting | typeof ContentInput.Type>
export const TemplateInputs = Schema.Record(Schema.String, TemplateInput)
export type TemplateInputs = typeof TemplateInputs.Type

/** What was chosen for a template, as it is kept, and as Claude gives it. */
export const TemplateValues = Schema.Record(Schema.String, Schema.Json)
export type TemplateValues = typeof TemplateValues.Type

/** What a template is given, by input. */
export type InputsOf<Inputs extends TemplateInputs> = {
  readonly [Name in keyof Inputs]: Inputs[Name] extends Setting
    ? ValueOf<Inputs[Name]>
    : Inputs[Name] extends { readonly kind: "content" }
      ? DrawnContent
      : Inputs[Name] extends { readonly optional: true }
        ? string | null
        : string
}

/** In the cells of a grid of twelve columns. */
export const TemplateSize = Schema.Struct({ w: Schema.Number, h: Schema.Number })
export type TemplateSize = typeof TemplateSize.Type

/** A piece of interface that can be shown anywhere, as its plugin declares it. */
export interface TemplateSpec {
  readonly name: UiText
  readonly description: UiText
  /** The name of a lucide icon. */
  readonly icon: string
  /** For Claude, which picks it: when it is the one to show. */
  readonly when: string
  readonly inputs?: TemplateInputs
  /** Everywhere without it. */
  readonly places?: ReadonlyArray<TemplatePlace>
  /** The smallest it can be and still be read. */
  readonly least?: TemplateSize
  /** What it takes when it is added. */
  readonly size?: TemplateSize
  /** The one it is shown in the place of, wherever that one was put: `issues.issues.list`. */
  readonly insteadOf?: string
  /** It is on the home page until I change it, with these inputs. */
  readonly atHome?: TemplateValues
}
/** Those of a plugin, by name: `live` of `issues` is `issues.live` wherever it is kept. */
export type TemplateSpecs = Readonly<Record<string, TemplateSpec>>

/** A template of the catalog, whoever brings it. */
export const TemplateInfo = Schema.Struct({
  /** It never changes: what was placed is found by it, and one of mine takes its place. */
  id: Schema.String,
  name: Text,
  description: Text,
  icon: Schema.String,
  when: Schema.String,
  /** Who brings it: "Issues". */
  from: Text,
  inputs: TemplateInputs,
  places: Schema.Array(TemplatePlace),
  least: TemplateSize,
  size: TemplateSize,
  /** The plugin whose page has the code that draws it, and the name it has there. */
  draws: Schema.Struct({ plugin: Schema.String, name: Schema.String }),
  /** What it is made from, when one code draws many: a store, a kind of thing that runs. */
  of: Schema.NullOr(Schema.String),
  /** The one it says it does better. */
  insteadOf: Schema.NullOr(Schema.String),
  /** The inputs it has on the home page from the start; `null` when it is not there. */
  atHome: Schema.NullOr(TemplateValues),
  /** The one shown in its place, as the catalog found it. */
  replacedBy: Schema.NullOr(Schema.String),
})
export type TemplateInfo = typeof TemplateInfo.Type

const LEAST: TemplateSize = { w: 3, h: 2 }
const SIZE: TemplateSize = { w: 6, h: 4 }

/** A template as the catalog lists it, from what its plugin says of it. */
export const templateInfo = (
  spec: TemplateSpec,
  brought: Pick<TemplateInfo, "id" | "from" | "draws"> & { readonly of?: string },
): TemplateInfo => {
  const least = spec.least ?? LEAST
  return {
    inputs: {},
    places: TemplatePlace.literals,
    of: null,
    insteadOf: null,
    atHome: null,
    replacedBy: null,
    ...spec,
    ...brought,
    least,
    size: spec.size ?? { w: Math.max(SIZE.w, least.w), h: Math.max(SIZE.h, least.h) },
  }
}

export const TEMPLATE_NAME = /^[a-z][a-zA-Z0-9-]*$/

/** The templates a plugin declares, as the catalog lists them. */
export const templatesOf = (plugin: {
  readonly id: string
  readonly name: UiText
  readonly templates: TemplateSpecs
}): ReadonlyArray<TemplateInfo> =>
  Object.entries(plugin.templates).map(([name, spec]) =>
    templateInfo(spec, {
      id: `${plugin.id}.${name}`,
      from: plugin.name,
      draws: { plugin: plugin.id, name },
    }),
  )

/**
 * The catalog, where each template whose place is taken says by which: what I chose first, by the
 * id of the one it replaces, then the last that says so. Nothing is taken out, for what was placed
 * is found by its id.
 */
export const withReplaced = (
  all: ReadonlyArray<TemplateInfo>,
  chosen: Readonly<Record<string, string>> = {},
): ReadonlyArray<TemplateInfo> => {
  const ids = new Map(all.map((one) => [one.id, one]))
  const better = new Map([
    ...all.flatMap((one) => {
      const other = one.insteadOf === null ? undefined : ids.get(one.insteadOf)
      // One that asks for more would show nothing there, and the other would be gone.
      return other !== undefined && canTakePlace(one, other) ? [[other.id, one.id] as const] : []
    }),
    // The one I chose may be gone, or ask for more since: the first is shown again.
    ...Object.entries(chosen).filter(([id, by]) => {
      const one = ids.get(by)
      const other = ids.get(id)
      return one !== undefined && (other === undefined || canTakePlace(one, other))
    }),
  ])
  const last = (first: string): string => {
    const seen = new Set([first])
    for (let id = first; ; ) {
      const next = better.get(id)
      if (next === undefined || next === id) return id
      // Each in the place of the other: then none is.
      if (seen.has(next)) return first
      seen.add(next)
      id = next
    }
  }
  return all.map((one) => {
    const shown = last(one.id)
    return { ...one, replacedBy: shown === one.id ? null : shown }
  })
}

/** The one shown where `asked` was placed. */
export const shownAs = (all: ReadonlyArray<TemplateInfo>, asked: TemplateInfo): TemplateInfo =>
  all.find((one) => one.id === asked.replacedBy) ?? asked

/** Whether `one` shows something with what `other` was given: it asks for nothing more. */
export const canReplace = (
  { inputs }: Pick<TemplateInfo, "inputs">,
  other: Pick<TemplateInfo, "inputs">,
): boolean =>
  Object.entries(inputs).every(([name, input]) => {
    const given = Object.hasOwn(other.inputs, name) ? other.inputs[name] : undefined
    if (isOfDaive(input)) {
      if (given === undefined) return input.optional === true
      return (
        isOfDaive(given) &&
        inputKey(given) === inputKey(input) &&
        (input.optional === true || given.optional !== true)
      )
    }
    return given === undefined ? input.kind !== "content" : given.kind === input.kind
  })

/** Whether `one` goes to every place of `other`. */
export const goesWherever = (
  one: Pick<TemplateInfo, "places">,
  other: Pick<TemplateInfo, "places">,
): boolean => other.places.every((place) => one.places.includes(place))

/** Whether `one` may be shown wherever `other` was placed. */
export const canTakePlace = (
  one: Pick<TemplateInfo, "inputs" | "places">,
  other: Pick<TemplateInfo, "inputs" | "places">,
): boolean => canReplace(one, other) && goesWherever(one, other)

/** What an input is of, the same for all that ask the same; `null` for a choice of its own. */
export const inputKey = (input: TemplateInput): string | null =>
  !isOfDaive(input)
    ? null
    : input.kind === "reference"
      ? `reference ${input.of}`
      : input.kind === "view"
        ? `view ${input.store}`
        : `value ${input.store} ${input.field}`

/** The same, when one answer is that of all a place shows; `null` for what is of one template. */
export const onceKey = (input: TemplateInput): string | null =>
  isOfDaive(input) && input.once === true ? inputKey(input) : null

/** It is something of Daive, given by its id, and not a choice like those of the settings. */
export const isOfDaive = <I extends { readonly kind: string }>(
  input: I,
): input is Extract<I, { readonly kind: OfDaive["kind"] }> =>
  input.kind === "reference" || input.kind === "view" || input.kind === "value"

const isContent = Schema.is(DrawnContent)
const isGiven = (value: unknown) => value !== undefined && value !== null && value !== ""

/**
 * What `inputs` are given, from what was chosen: what nobody chose starts as the template says.
 * What it does not ask for is left out, for it may have asked for it once.
 */
export const readInputs = (
  inputs: TemplateInputs,
  values: TemplateValues,
): Result.Result<TemplateValues, { readonly input: string; readonly label: UiText }> => {
  const read: Record<string, Schema.Json> = {}
  for (const [name, input] of Object.entries(inputs)) {
    const value = Object.hasOwn(values, name) ? values[name] : undefined
    const wrong = Result.fail({ input: name, label: input.label })
    if (isOfDaive(input)) {
      if (isGiven(value) ? typeof value !== "string" : input.optional !== true) return wrong
      read[name] = isGiven(value) ? (value as string) : null
    } else if (input.kind === "content") {
      if (!isContent(value)) return wrong
      read[name] = value as Schema.Json
    } else if (value === undefined || value === null) {
      read[name] = initialOf(input) as Schema.Json
    } else if (accepts(input, value)) read[name] = value as Schema.Json
    else return wrong
  }
  return Result.succeed(read)
}

/** Without what it does not ask for, or not any more: who writes more than it takes is told so. */
export const askedBy = (
  { inputs }: Pick<TemplateInfo, "inputs">,
  values: TemplateValues,
): TemplateValues =>
  Object.fromEntries(Object.entries(values).filter(([name]) => Object.hasOwn(inputs, name)))

/** The same, for who is told why it is not shown. */
export const inputsOrFailure = (inputs: TemplateInputs, values: TemplateValues) =>
  Result.mapError(readInputs(inputs, values), ({ input }) =>
    Failure.of(`The template needs "${input}", or cannot take what it was given.`),
  )

/**
 * The input that takes one thing of a kind, `issue`, when nothing else has to be chosen: this is
 * how a template is offered for what I look at. `null` when it does not show one.
 */
export const inputFor = (
  { inputs }: Pick<TemplateInfo, "inputs">,
  prefix: string,
): string | null => {
  const needed = Object.entries(inputs).filter(
    ([, input]) => input.kind === "content" || (isOfDaive(input) && input.optional !== true),
  )
  const [only] = needed
  return needed.length === 1 && only?.[1].kind === "reference" && only[1].of === prefix
    ? only[0]
    : null
}
