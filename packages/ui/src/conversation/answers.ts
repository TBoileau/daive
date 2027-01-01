/** What the person answers to one question: what they pick, and what they write. */
export interface Answer {
  readonly picked: ReadonlyArray<string>
  readonly other: string
}

export type Answers = Readonly<Record<string, Answer>>

export const EMPTY_ANSWER: Answer = { picked: [], other: "" }

export const answered = (answer: Answer | undefined): boolean =>
  answer !== undefined && (answer.picked.length > 0 || answer.other.trim() !== "")

/** One answer takes the place of the other, written one included; several add up. */
export const pick = (answer: Answer, value: string, many: boolean): Answer =>
  !many
    ? { picked: [value], other: "" }
    : {
        ...answer,
        picked: answer.picked.includes(value)
          ? answer.picked.filter((one) => one !== value)
          : [...answer.picked, value],
      }
