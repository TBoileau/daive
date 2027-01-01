import type { ReactNode } from "react"
import type { LucideIcon } from "../types.ts"

/** Something a message may point at after `@`: a kind, one thing of it, a file. */
export interface ComposerReference {
  /** What is written after `@`: `agent/review`, `agent/`, `src/app.ts`. */
  readonly text: string
  readonly label: string
  readonly description?: ReactNode
  readonly icon?: LucideIcon | undefined
  /** It only leads further (a kind, a folder): the list goes on with what is in it. */
  readonly more?: boolean | undefined
}

export interface Mention {
  /** Where its `@` is. */
  readonly start: number
  /** What follows the `@`, up to the caret. */
  readonly typed: string
  /** Its quote is still open. */
  readonly quoted: boolean
}

/** The reference being typed at the caret. One with spaces is between quotes: `@"my notes/a.md"`. */
export const mentionTyped = (value: string, caret: number): Mention | null => {
  const found = /(?:^|[\s([{])@("[^"\n]*|[^\s"]*)$/.exec(value.slice(0, caret))
  if (found === null) return null
  const word = found[1] ?? ""
  return { start: caret - word.length - 1, typed: word.replace(/^"/, ""), quoted: word[0] === '"' }
}

/** The message once `picked` stands for what was typed, and where the caret goes. */
export const withMention = (
  value: string,
  mention: Mention,
  picked: Pick<ComposerReference, "text" | "more">,
): { readonly value: string; readonly caret: number } => {
  const before = value.slice(0, mention.start)
  const caretAt = mention.start + 1 + mention.typed.length + (mention.quoted ? 1 : 0)
  // The end of the word goes with it, not what closes the sentence around it.
  const after = value
    .slice(caretAt)
    .replace(mention.quoted ? /^"/ : /^[^\s"]*?(?=[)\]},.;:!?]*(?:[\s"]|$))/, "")
  const quoted = /\s/.test(picked.text)
  const word = quoted ? `@"${picked.text}${picked.more ? "" : '"'}` : `@${picked.text}`
  const closes = /^[)\]},.;:!?]/.test(after)
  const rest = picked.more || closes || /^\s/.test(after) ? after : ` ${after}`
  // Past the space that follows it: one goes on with the sentence.
  const caret = before.length + word.length + (picked.more || closes ? 0 : 1)
  return { value: `${before}${word}${rest}`, caret }
}
