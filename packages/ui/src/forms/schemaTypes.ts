/** What a value may be, as a person describes it: the fields of a form, of a store, of an event. */
export type SchemaType =
  | { readonly kind: "text" | "markdown" | "number" | "boolean" | "date" | "url" | "json" }
  | { readonly kind: "choice"; readonly options: ReadonlyArray<string> }
  | { readonly kind: "list"; readonly of: SchemaType }
  | { readonly kind: "object"; readonly fields: ReadonlyArray<SchemaField> }
  /** One described elsewhere, by its name. */
  | { readonly kind: "ref"; readonly to: string }

export interface SchemaField {
  readonly name: string
  readonly label?: string | undefined
  readonly help?: string | undefined
  readonly required: boolean
  readonly type: SchemaType
}

export type SchemaKind = SchemaType["kind"]

/** A name that reads as one word wherever it is used: `dueDate`, `due_date`. */
const FIELD_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/

/** What every object has already (`constructor`) is no name: it would be read as a value. */
export const isFieldName = (name: string): boolean =>
  FIELD_NAME.test(name) && !(name in Object.prototype)

/** A list holds no list, and nothing is deeper: a form of it would not be readable. */
export const MAX_DEPTH = 3

export const typeOfKind = (kind: SchemaKind, before?: SchemaType): SchemaType => {
  switch (kind) {
    case "choice":
      return before?.kind === "list" && before.of.kind === "choice"
        ? before.of
        : { kind, options: [] }
    case "list":
      return {
        kind,
        of: before === undefined || before.kind === "list" ? { kind: "text" } : before,
      }
    case "object":
      // A list of objects made an object keeps its fields.
      return before?.kind === "list" && before.of.kind === "object"
        ? before.of
        : { kind, fields: [] }
    case "ref":
      return { kind, to: "" }
    default:
      return { kind }
  }
}

/** What is wrong with each field's name, by its index. */
export const nameProblems = (
  fields: ReadonlyArray<SchemaField>,
): ReadonlyArray<"missing" | "invalid" | "twice" | null> =>
  fields.map((field, index) =>
    field.name === ""
      ? "missing"
      : !isFieldName(field.name)
        ? "invalid"
        : fields.findIndex((one) => one.name === field.name) !== index
          ? "twice"
          : null,
  )

const typeIsWhole = (type: SchemaType, depth: number): boolean => {
  switch (type.kind) {
    case "choice":
      return type.options.length > 0
    case "list":
      return type.of.kind !== "list" && typeIsWhole(type.of, depth)
    case "object":
      return depth < MAX_DEPTH && fieldsAreWhole(type.fields, depth + 1)
    case "ref":
      return type.to !== ""
    default:
      return true
  }
}

const fieldsAreWhole = (fields: ReadonlyArray<SchemaField>, depth: number): boolean =>
  nameProblems(fields).every((problem) => problem === null) &&
  fields.every((field) => typeIsWhole(field.type, depth))

/** Nothing is missing in it, at any depth, and nothing is too deep for a form: it can be saved. */
export const schemaIsWhole = (fields: ReadonlyArray<SchemaField>): boolean =>
  fieldsAreWhole(fields, 0)

/** A name no field has yet: `field`, `field2`. */
export const freeName = (fields: ReadonlyArray<SchemaField>, base: string): string => {
  const taken = new Set(fields.map((field) => field.name))
  if (!taken.has(base)) return base
  let n = 2
  while (taken.has(`${base}${n}`)) n += 1
  return `${base}${n}`
}
