type Json = Readonly<Record<string, unknown>>
const isRecord = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value)

/** Of a snippet, `$`, `}` and `\` are signs. */
const plain = (text: string) => text.replace(/[\\$}]/g, "\\$&")

const startOf = (schema: unknown): readonly [before: string, inside: string, after: string] => {
  if (!isRecord(schema)) return ["", "undefined", ""]
  const [first] = Array.isArray(schema.enum) ? (schema.enum as ReadonlyArray<unknown>) : []
  if (first !== undefined) return ["", JSON.stringify(first), ""]
  if (schema.type === "string") return ['"', "", '"']
  if (schema.type === "number" || schema.type === "integer") return ["", "0", ""]
  if (schema.type === "boolean") return ["", "true", ""]
  if (schema.type === "array") return ["[", "", "]"]
  return ["", "undefined", ""]
}

/** The call of an action as a snippet: what it must be given, to be gone through with Tab. */
export const callOf = ({ id, input }: { readonly id: string; readonly input: unknown }) => {
  const { properties, required } = isRecord(input) ? input : {}
  const fields = (Array.isArray(required) ? (required as ReadonlyArray<unknown>) : []).map(
    (name, index) => {
      const key = String(name)
      const [before, inside, after] = startOf(isRecord(properties) ? properties[key] : undefined)
      const label = /^[A-Za-z_]\w*$/.test(key) ? key : plain(JSON.stringify(key))
      return `${label}: ${before}\${${index + 1}:${plain(inside)}}${after}`
    },
  )
  const given = fields.length === 0 ? "" : `, { ${fields.join(", ")} }`
  return `await act(${plain(JSON.stringify(id))}${given})`
}

const TAKES = /defineScript\(\s*(?:async\s*)?\(\s*(?:\{([^{}]*)\})?\s*\)/d

/**
 * What to change in `source` for the script to take `name` from what it is given: `null` when it
 * does, or when it takes it in a way of its own.
 */
export const takingEdit = (source: string, name: string) => {
  const found = TAKES.exec(source)
  if (found === null) return null
  const [whole] = found
  const inside = found.indices?.[1]
  if (inside === undefined) {
    const at = found.index + whole.lastIndexOf("(") + 1
    return { offset: at, length: found.index + whole.length - 1 - at, text: `{ ${name} }` }
  }
  const held = found[1] ?? ""
  const taken = held.replace(/\/\/.*|\/\*[\s\S]*?\*\//g, "").split(",")
  if (taken.some((one) => one.split(/[:=]/)[0]?.trim() === name)) return null
  const [from, to] = inside
  // First, and the rest as it was: a name cannot come after `...others`, nor after a comment.
  return held.trim() === ""
    ? { offset: from, length: to - from, text: ` ${name} ` }
    : { offset: from, length: 0, text: ` ${name},` }
}

/**
 * Where a line can be added to what `source` does, before what it returns at its end: where the
 * caret goes when I never put it anywhere. `null` when it is not written as usual.
 */
export const newLineIn = (source: string) => {
  const start = source.indexOf("defineScript(")
  const end = start === -1 ? -1 : source.indexOf("\n})", start)
  if (end === -1) return null
  const returned = source.lastIndexOf("\n  return ", end)
  // One in the middle returns from something else, or early.
  const isLast = returned > start && !/\n {2}[^\s})\]]/.test(source.slice(returned + 1, end))
  const offset = (isLast ? returned : end) + 1
  return { offset, line: source.slice(0, offset).split("\n").length }
}
