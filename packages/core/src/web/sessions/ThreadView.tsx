import { KeepOnHome, TemplateSlot } from "@daive/sdk/web"
import { writtenAs } from "@daive/sdk/work"
import {
  Banner,
  Button,
  Message,
  RelativeTime,
  TemplateInAnswer,
  Thinking,
  ToolCall,
} from "@daive/ui"
import { Markdown } from "@daive/ui/content"
import { useT, useText } from "@daive/ui/i18n/react"
import { Option, Schema } from "effect"
import { memo, useMemo, useState } from "react"
import { DRAWING } from "../../shared/core.ts"
import type { Shown, ThreadEntry } from "../../shared/sessions.ts"
import { SessionsMessages } from "../../shared/sessionsMessages.ts"
import { shownBy } from "../../shared/shownBy.ts"
import { useToolLook } from "../automations/toolLook.ts"
import { CitedText, useChip, useCited, WithNames } from "./Cited.tsx"
import { citedIn } from "./references.ts"
import { ToolDetail } from "./ToolDetail.tsx"
import { goesOn, type Turn, turnsOf } from "./thread.ts"

/** How many entries are drawn at first: a long conversation is read from its end. */
const DRAWN = 150

/** All that was said in a session, the last of it first drawn. */
export const ThreadView = ({
  entries,
  author,
  working,
}: {
  readonly entries: ReadonlyArray<ThreadEntry>
  /** Who answers: Claude, or Dave. */
  readonly author: string
  readonly working: boolean
}) => {
  const t = useT(SessionsMessages)
  // Counted from the start: what comes does not push out what one reads.
  const [from, setFrom] = useState(() => Math.max(0, entries.length - DRAWN))
  const first = Math.min(from, entries.length)
  const drawn = useMemo(() => entries.slice(first), [entries, first])
  const turns = useMemo(() => turnsOf(drawn), [drawn])
  return (
    <WithNames cited={citedIn(drawn)}>
      {first === 0 ? null : (
        <Button
          size="sm"
          variant="ghost"
          className="self-center"
          onClick={() => setFrom(Math.max(0, first - DRAWN))}
        >
          {t("showBefore")}
        </Button>
      )}
      {turns.map((turn) => (
        <TurnView key={turn.id} turn={turn} author={author} />
      ))}
      {working && !goesOn(entries.at(-1)) ? <Thinking active /> : null}
    </WithNames>
  )
}

const TurnView = ({
  turn: { from, entries },
  author,
}: {
  readonly turn: Turn
  readonly author: string
}) => {
  const t = useT(SessionsMessages)
  const [first] = entries
  const at = first?.at ?? null
  const time = at === null ? undefined : <RelativeTime at={at} />
  const all = entries.map((entry) => <EntryView key={entry.id} entry={entry} />)
  if (from === "note") return all
  if (first?.kind === "told") {
    if (first.ended !== null) return all
    return (
      <Message from="assistant" author={t("fromClaude", { name: first.from.name })} time={time}>
        {all}
      </Message>
    )
  }
  if (from === "me") {
    const images = first?.kind === "me" ? first.images : 0
    return (
      <Message
        from="user"
        author={t("me")}
        time={time}
        attachments={
          images === 0 ? undefined : (
            <span className="text-small text-tertiary">{t("countImages", { count: images })}</span>
          )
        }
      >
        {all}
      </Message>
    )
  }
  return (
    <Message from="assistant" author={author} time={time}>
      <div className="flex min-w-0 flex-col gap-3">{all}</div>
    </Message>
  )
}

/** Drawn again only when it changes: the one being written does, many times a second. */
const EntryView = memo(({ entry }: { readonly entry: ThreadEntry }) => {
  const text = useText()
  switch (entry.kind) {
    case "me":
      return <CitedText>{entry.text}</CitedText>
    case "told":
      return <ToldView entry={entry} />
    case "claude":
      return <Words text={entry.text} writing={entry.writing} />
    case "thinking":
      return (
        <Thinking active={entry.writing} durationMs={entry.ms ?? undefined}>
          {entry.text === "" ? undefined : <Markdown source={entry.text} variant="compact" />}
        </Thinking>
      )
    case "tool":
      return <ToolView entry={entry} />
    case "note":
      return entry.tone === "danger" ? (
        <Banner tone="danger">{text(entry.text)}</Banner>
      ) : (
        <Message from="system" author="">
          {text(entry.text)}
        </Message>
      )
  }
})

const Words = ({ text, writing }: { readonly text: string; readonly writing: boolean }) => {
  const references = useCited()
  return <Markdown source={text} streaming={writing} references={references} />
}

const ENDED = { done: "runEnded", failed: "runFailed", stopped: "runStopped" } as const

const News = Schema.fromJsonString(
  Schema.Array(Schema.Struct({ title: Schema.String, data: Schema.optional(Schema.Unknown) })),
)
const readNews = Schema.decodeUnknownOption(News)

/** What Daive tells an orchestrator is written for it: only what happened is for me. */
const newsIn = (text: string): ReadonlyArray<string> =>
  Option.match(readNews(text), {
    onNone: () => [text],
    onSome: (all) =>
      all.map(({ title, data }) => (typeof data === "string" ? `${title} ${data}` : title)),
  })

/** What another session says, or that a run this one started is over. */
const ToldView = ({
  entry: { from, ended, text },
}: {
  readonly entry: Extract<ThreadEntry, { readonly kind: "told" }>
}) => {
  const t = useT(SessionsMessages)
  const chip = useChip(writtenAs({ prefix: from.type, id: from.id }))
  if (from.type === "daive") {
    return newsIn(text).map((line, at) => (
      <Message key={at} from="system" author="">
        {line}
      </Message>
    ))
  }
  if (ended === null) return <Words text={text} writing={false} />
  return (
    <Message from="system" author="">
      {chip ?? from.name} {t(ENDED[ended])}
    </Message>
  )
}

const ToolView = ({
  entry,
}: {
  readonly entry: Extract<ThreadEntry, { readonly kind: "tool" }>
}) => {
  const shown = useMemo(() => shownBy(entry), [entry])
  return shown === null ? <Used entry={entry} /> : <ShownView shown={shown} at={entry.at} />
}

/** A piece of Daive in the answer. It goes on: what it showed then is under it. */
const ShownView = ({
  shown: { template, inputs, now },
  at,
}: {
  readonly shown: Shown
  readonly at: number | null
}) => (
  <TemplateInAnswer then={now} time={at === null ? undefined : <RelativeTime at={at} />}>
    <TemplateSlot
      template={template}
      inputs={inputs}
      place="session"
      actions={
        // What is answered is answered here.
        template === DRAWING ? null : <KeepOnHome template={template} inputs={inputs} />
      }
    />
  </TemplateInAnswer>
)

const Used = ({ entry }: { readonly entry: Extract<ThreadEntry, { readonly kind: "tool" }> }) => {
  const look = useToolLook()(entry.tool)
  return (
    <ToolCall {...look} target={entry.target || undefined} status={entry.status}>
      <ToolDetail {...entry} />
    </ToolCall>
  )
}
