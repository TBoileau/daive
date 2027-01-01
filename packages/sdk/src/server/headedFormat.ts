import { Effect, Schema } from "effect"
import { isMap, parse, parseDocument, stringify } from "yaml"
import { Failure } from "../plugin/index.ts"
import type { FileFormat } from "./projectFiles.ts"

/** What a file says of itself, in YAML at its top, then what it holds: `---`, `name: Review`, `---`. */
export interface Headed<H> {
  readonly head: H
  readonly body: string
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** `next` in YAML, in what was `written` by hand: its comments and its order stay. */
const rewritten = (written: string, next: Readonly<Record<string, unknown>>) => {
  const document = parseDocument(written)
  if (!isMap(document.contents)) return stringify(next, { lineWidth: 0 })
  const before: Readonly<Record<string, unknown>> = document.toJS()
  for (const name of Object.keys(before)) {
    if (!Object.hasOwn(next, name)) document.delete(name)
  }
  for (const [name, value] of Object.entries(next)) {
    if (!same(before[name], value)) document.set(name, document.createNode(value))
  }
  return document.toString({ lineWidth: 0, flowCollectionPadding: false })
}

/**
 * Files with a head. What is at its initial value is not written. A word that `head` does not know is
 * refused: a typo would say the contrary of what was meant.
 */
export const headedFormat = <H extends object>({
  extension,
  head,
  initial,
  opens = "---",
  closes = "---",
}: {
  readonly extension: string
  /** What it may say: all but what has no initial value is optional. */
  readonly head: Schema.Codec<Partial<H>, unknown>
  readonly initial: H
  /** The line before it and the one after: what the language of the body takes for a comment. */
  readonly opens?: string | undefined
  readonly closes?: string | undefined
}): FileFormat<Headed<H>> => ({
  extension,
  decode: Effect.fnUntraced(function* (content) {
    const lines = content.split(/\r?\n/)
    const end = lines.indexOf(closes, 1)
    if (lines[0] !== opens || end === -1) {
      return yield* Failure.of(`It says nothing of itself: between ${opens} and ${closes}.`)
    }
    const said = yield* Effect.try({
      try: (): unknown => parse(lines.slice(1, end).join("\n")) ?? {},
      catch: Failure.from,
    })
    const read = yield* Schema.decodeUnknownEffect(head)(said, { onExcessProperty: "error" }).pipe(
      Effect.mapError(Failure.from),
    )
    return {
      head: { ...initial, ...read },
      body: lines
        .slice(end + 1)
        .join("\n")
        .replace(/^\n/, ""),
    }
  }),
  encode: Effect.fnUntraced(function* (value, before) {
    const told = Object.entries(value.head).filter(
      ([name, one]) => !same(one, initial[name as keyof H]),
    )
    const written = yield* Schema.encodeEffect(head)(Object.fromEntries(told) as Partial<H>).pipe(
      Effect.mapError(Failure.from),
    )
    const lines = before?.split(/\r?\n/) ?? []
    const yaml = rewritten(
      lines.slice(1, Math.max(1, lines.indexOf(closes, 1))).join("\n"),
      written as Readonly<Record<string, unknown>>,
    )
    // The language of the body would read on from there.
    const early = closes.endsWith("*/") && yaml.includes("*/")
    if (early) return yield* Failure.of('What it says of itself cannot contain "*/".')
    const content = `${opens}\n${yaml}${closes}\n\n${value.body.trimEnd()}\n`
    return before?.includes("\r\n") ? content.replace(/\r?\n/g, "\r\n") : content
  }),
})
