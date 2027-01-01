import { Result } from "effect"
import { Yaml } from "effect/encoding"

/** A `SKILL.md`, cut so that its parts put back together are the file again. */
interface SkillText {
  /** Up to the front matter: its opening line. */
  readonly opening: string
  readonly yaml: string
  /** Its closing line, and the blank lines before the instructions. */
  readonly closing: string
  readonly body: string
}

const PARTS = /^(\uFEFF?---[ \t]*\r?\n)([\s\S]*?)(?<=\n)(---[ \t]*(?:\r?\n|$)(?:[ \t]*\r?\n)*)/

export const partsOf = (text: string): SkillText => {
  const [whole = "", opening = "", yaml = "", closing = ""] = PARTS.exec(text) ?? []
  return { opening, yaml, closing, body: text.slice(whole.length) }
}

const lines = (text: string) => text.replaceAll("\r\n", "\n")
const ending = (text: string) => (text.includes("\r\n") ? "\r\n" : "\n")

/** The instructions as a page edits them: a field of a page knows one end of line. */
export const instructionsOf = (text: string) => lines(partsOf(text).body)

export const withInstructions = (text: string, instructions: string) => {
  if (instructions === instructionsOf(text)) return text
  const { opening, body } = partsOf(text)
  const end = ending(text)
  const next = text.slice(0, text.length - body.length) + lines(instructions).replaceAll("\n", end)
  // Between two lines of `---`, what is said to Claude would become what rules it.
  return opening === "" && partsOf(next).opening !== "" ? `---${end}---${end}${end}${next}` : next
}

const KEY = "description"
/** The line that starts it, then all that is further in, as YAML has it. */
const ENTRY =
  /^(?:description|"description"|'description')[ \t]*:(?:[ \t].*|\r?)(?:\n(?:[ \t].*|\r?)(?=\n|$))*/m
/** Several lines under `|` or `>`, where a `#` is a word like any other. */
const BLOCK = /^[^:]*:[ \t]*[|>][^\s#]*([ \t]+#.*)?/

const recordOf = (yaml: string): Readonly<Record<string, unknown>> | null => {
  const read = Result.getOrElse(Yaml.parse(yaml), (): unknown => undefined)
  if (read === null) return {}
  return typeof read === "object" && !Array.isArray(read)
    ? (read as Readonly<Record<string, unknown>>)
    : null
}

/** `description: Use it when: …` is not YAML, and Claude Code reads it as it was meant. */
const asMeant = (yaml: string) =>
  yaml.replace(/^([\w-]+:[ \t]+)(\S.*)$/gm, (line, key: string, words: string) =>
    /^["']/.test(words) || Result.isSuccess(Yaml.parse(line))
      ? line
      : key + JSON.stringify(words.trimEnd()),
  )

const fieldsOf = (yaml: string) => recordOf(yaml) ?? recordOf(asMeant(yaml))

/** What the front matter says the skill is for; `null` when it cannot be read. */
export const descriptionOf = (text: string): string | null => {
  const { opening, yaml } = partsOf(text)
  // One that is opened and never closed: another one on top of it would hide the mistake.
  if (opening === "") return /^\uFEFF?---[ \t]*\r?\n/.test(text) ? null : ""
  const fields = fieldsOf(yaml)
  if (fields === null) return null
  const said = fields[KEY] ?? ""
  return typeof said === "string" ? said.trim() : null
}

/** The comment on what it says; `null` when it has others, which would be lost. */
const commentOf = (entry: string) => {
  const block = BLOCK.exec(entry)
  if (block !== null) return block[1] ?? ""
  const quoted = /^[^:]*:[ \t]*(?:"(?:[^"\\]|\\[\s\S])*"|'(?:[^']|'')*')([\s\S]*)$/.exec(entry)
  if (quoted !== null) return quoted[1]?.trimEnd() ?? ""
  const all = entry.split("\n")
  const last = all.pop() ?? ""
  return all.some((line) => /\s#/.test(line)) ? null : (/[ \t]#.*$/.exec(last)?.[0].trimEnd() ?? "")
}

/** An entry without the blank lines and the comments after it. */
const withoutEnd = (entry: string) => {
  if (BLOCK.test(entry)) return entry.trimEnd()
  const all = entry.split("\n")
  while (all.length > 1 && /^[ \t]*(?:#|$)/.test(all.at(-1) ?? "")) all.pop()
  return all.join("\n")
}

/**
 * The file with another description, and every other line as it was: its keys, known or not, their
 * order and the comments. `null` when that cannot be done without losing something.
 */
export const withDescription = (text: string, description: string): string | null => {
  const wanted = lines(description).trim()
  const before = descriptionOf(text)
  if (before === null) return null
  if (before === wanted) return text
  const end = ending(text)
  const printed = Result.getOrElse(Yaml.stringify({ [KEY]: wanted }), () => "").trimEnd()
  const { opening, yaml, closing, body } = partsOf(text)
  if (opening === "") return `---${end}${printed.replaceAll("\n", end)}${end}---${end}${end}${text}`

  const found = ENTRY.exec(lines(yaml))
  const all = lines(yaml)
  const entry = withoutEnd(found?.[0] ?? "")
  // What is not YAML has no comment: `PR #12` is all words.
  const comment = recordOf(yaml) === null ? "" : commentOf(entry)
  if (comment === null) return null
  const [first = "", ...others] = printed.split("\n")
  const written = [first + comment, ...others].join("\n")
  const changed =
    found === null
      ? `${all}${written}\n`
      : all.slice(0, found.index) + written + all.slice(found.index + entry.length)
  const next = opening + changed.replaceAll("\n", end) + closing + body
  // Read again rather than trusted: YAML has more ways to write a text than are known here.
  const rest = (from: string) => JSON.stringify({ ...fieldsOf(lines(from)), [KEY]: null })
  const isKept = found === null || rest(all) === rest(changed)
  return descriptionOf(next) === wanted && isKept ? next : null
}

/** A `SKILL.md` that says what it is called and what it is for. */
export const newSkill = (name: string, description: string, instructions: string) => {
  const yaml = Result.getOrThrow(Yaml.stringify({ name, description: lines(description).trim() }))
  return `---\n${yaml}---\n\n${lines(instructions).trimEnd()}\n`
}
