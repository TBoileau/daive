import { Schema } from "effect"
import { Text } from "../i18n/index.ts"
import { ItemRef } from "../work/itemRef.ts"
import { TemplateValues } from "./template.ts"

/** What can be said to something that asks. */
export const WaitingOption = Schema.Struct({
  id: Schema.String,
  label: Text,
  help: Schema.optionalKey(Text),
  /** `go`: what it would rather hear. `stop`: it does nothing then. */
  tone: Schema.optionalKey(Schema.Literals(["go", "stop"])),
  /** It lasts longer than this time: "Always". */
  lasts: Schema.optionalKey(Schema.Boolean),
})
export type WaitingOption = typeof WaitingOption.Type

/** One thing that is asked. */
export const WaitingAsk = Schema.Struct({
  id: Schema.String,
  /** Empty when what it is about says it all. */
  text: Text,
  options: Schema.Array(WaitingOption),
  /** Several of them may be picked. */
  many: Schema.Boolean,
  /** It can be answered in words, with an option or without. */
  words: Schema.Boolean,
})
export type WaitingAsk = typeof WaitingAsk.Type

/** One thing that waits for me: to be done on its page, or to be answered where it is shown. */
export const WaitingItem = Schema.Struct({
  id: Schema.String,
  title: Schema.String,
  /** Why it waits for me. */
  reason: Text,
  /** The page where I can act. */
  href: Schema.String,
  /** Since when, in ms since the epoch. */
  at: Schema.Number,
  /** Who asks: a session, a run. */
  from: Schema.optionalKey(Schema.Struct({ name: Schema.String, href: Schema.String })),
  /** What it is on: what follows this item knows that it waits. */
  item: Schema.optionalKey(ItemRef),
  /** What there is to read before I answer, in Markdown. */
  context: Schema.optionalKey(Schema.String),
  /** The same, as a template shows it: the pull request a review is about. */
  shows: Schema.optionalKey(Schema.Struct({ template: Schema.String, inputs: TemplateValues })),
  /** What can be said to it; I act on its page without it. */
  asks: Schema.optionalKey(Schema.Array(WaitingAsk)),
  /** A yes writes out of Daive: a comment, a merge. */
  outside: Schema.optionalKey(Schema.Boolean),
})
export type WaitingItem = typeof WaitingItem.Type

/** Who answered: me, or what follows a space for me. */
export const AnsweredBy = Schema.Union([
  Schema.Struct({ type: Schema.Literal("me") }),
  Schema.Struct({ type: Schema.Literal("space"), id: Schema.String, name: Schema.String }),
])
export type AnsweredBy = typeof AnsweredBy.Type

/** What is said to what asks, by the id of each thing it asks. */
export const WaitingAnswer = Schema.Record(
  Schema.String,
  Schema.Struct({ options: Schema.Array(Schema.String), words: Schema.String }),
)
export type WaitingAnswer = typeof WaitingAnswer.Type

/** What is wrong in an answer: the id of what is not answered, or of what is not asked. */
export const missingIn = (
  asks: ReadonlyArray<WaitingAsk>,
  answer: WaitingAnswer,
): string | null => {
  const missing = asks.find(({ id, options, many, words }) => {
    const said = Object.hasOwn(answer, id) ? answer[id] : undefined
    if (said === undefined) return true
    const isOffered = said.options.every((one) => options.some((option) => option.id === one))
    const hasWords = said.words.trim() !== ""
    return (
      !isOffered ||
      new Set(said.options).size < said.options.length ||
      (said.options.length > 1 && !many) ||
      (hasWords && !words) ||
      (said.options.length === 0 && !hasWords)
    )
  })
  const unasked = Object.keys(answer).find((id) => !asks.some((ask) => ask.id === id))
  return missing?.id ?? unasked ?? null
}
