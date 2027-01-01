import type { Session, SessionNews, ThreadEntry } from "../../shared/sessions.ts"

export interface Followed {
  readonly session: Session | null
  /** `null` until they are read. */
  readonly entries: ReadonlyArray<ThreadEntry> | null
}

export const NOTHING_YET: Followed = { session: null, entries: null }

/** What is known of a session once `news` is heard. */
export const followed = (known: Followed, news: SessionNews): Followed => {
  switch (news.type) {
    case "session":
      return { ...known, session: news.session }
    case "thread":
      return { ...known, entries: news.entries }
    case "entry": {
      const entries = known.entries ?? []
      // The one that goes on is among the last.
      const at = entries.findLastIndex(({ id }) => id === news.entry.id)
      return {
        ...known,
        entries: at < 0 ? [...entries, news.entry] : entries.with(at, news.entry),
      }
    }
    case "show":
      return known
  }
}

/** What someone says or does until another speaks. */
export interface Turn {
  readonly id: string
  readonly from: "me" | "told" | "claude" | "note"
  readonly entries: ReadonlyArray<ThreadEntry>
}

const speakerOf = ({ kind }: ThreadEntry): Turn["from"] =>
  kind === "me" || kind === "told" || kind === "note" ? kind : "claude"

export const turnsOf = (entries: ReadonlyArray<ThreadEntry>): ReadonlyArray<Turn> => {
  const turns: Array<Turn & { readonly entries: Array<ThreadEntry> }> = []
  for (const entry of entries) {
    const from = speakerOf(entry)
    const last = turns.at(-1)
    if (from === "claude" && last?.from === "claude") last.entries.push(entry)
    else turns.push({ id: entry.id, from, entries: [entry] })
  }
  return turns
}

/** Something shows that it goes on: a caret, a tool at work. */
export const goesOn = (entry: ThreadEntry | undefined) =>
  entry !== undefined &&
  (("writing" in entry && entry.writing) || (entry.kind === "tool" && entry.status === "running"))
