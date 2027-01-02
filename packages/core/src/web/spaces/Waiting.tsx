import { TemplateSlot, useLoadable, useRun } from "@daive/sdk/web"
import { Button, Card, QuestionRequest, RelativeTime, RequestInFull } from "@daive/ui"
import { Markdown } from "@daive/ui/content"
import { useT, useText } from "@daive/ui/i18n/react"
import { ArrowRight } from "lucide-react"
import { useState } from "react"
import { sessions } from "../../shared/sessions.ts"
import type { SpaceWaiting } from "../../shared/spaces.ts"
import { SpacesMessages } from "../../shared/spacesMessages.ts"
import { coreClient } from "../client.ts"
import { CitedText } from "../sessions/Cited.tsx"
import { sessionsAtom } from "../sessions/client.ts"
import { Request } from "../sessions/SessionRequests.tsx"

const keyOf = ({ plugin, id }: SpaceWaiting) => `${plugin} ${id}`

/** What waits for me in a space, one at a time and whole: the next one comes once it is answered. */
export const Waiting = ({ waiting }: { readonly waiting: ReadonlyArray<SpaceWaiting> }) => {
  const t = useT(SpacesMessages)
  const text = useText()
  /** Put behind the others, in the order I did it. */
  const [later, setLater] = useState<ReadonlyArray<string>>([])
  /** The one I am on: what comes meanwhile waits after it. */
  const [on, setOn] = useState<string | null>(null)
  const sorted = waiting
    .filter(({ blocks }) => blocks)
    .toSorted((a, b) => later.indexOf(keyOf(a)) - later.indexOf(keyOf(b)))
  const shown = sorted.find((one) => keyOf(one) === on) ?? sorted[0]
  if (shown === undefined) return null
  const key = keyOf(shown)
  if (key !== on) setOn(key)
  const after = sorted.length - 1
  const { from, title, href, at, why, outside, context, shows, reason, plugin } = shown
  return (
    <RequestInFull
      id={key}
      from={from === undefined ? { label: title, href } : { label: from.name, href: from.href }}
      time={<RelativeTime at={at} />}
      // What a session asks says it itself, under this.
      why={
        why !== "" ? (
          <CitedText>{why}</CitedText>
        ) : plugin === sessions.id ? undefined : (
          text(reason)
        )
      }
      outside={outside}
      context={
        context === undefined && shows === undefined ? undefined : (
          <div className="flex min-w-0 flex-col gap-4">
            {context === undefined ? null : <Markdown source={context} variant="compact" />}
            {shows === undefined ? null : (
              <TemplateSlot template={shows.template} inputs={shows.inputs} place="space" />
            )}
          </div>
        )
      }
      after={after}
      onLater={() => {
        setLater((now) => [...now.filter((one) => one !== key), key])
        setOn(null)
      }}
    >
      <Answer key={key} item={shown} label={t("open")} />
    </RequestInFull>
  )
}

/** How one is answered: as its session asks, as its plugin asks, or else on its page. */
const Answer = ({ item, label }: { readonly item: SpaceWaiting; readonly label: string }) => {
  const text = useText()
  const { value: all = [] } = useLoadable(sessionsAtom)
  const { run } = useRun(coreClient.mutation("AnswerWaiting"))
  const [pending, setPending] = useState(false)
  for (const session of all) {
    const request = session.requests.find(({ id }) => id === item.id)
    if (request !== undefined) return <Request session={session} request={request} />
  }
  if (item.asks === undefined) {
    return (
      <Card>
        <div className="flex flex-col items-start gap-3">
          <p className="text-body font-medium text-primary">{item.title}</p>
          <Button variant="primary" icon={ArrowRight} href={item.href}>
            {label}
          </Button>
        </div>
      </Card>
    )
  }
  return (
    <QuestionRequest
      id={item.id}
      title={item.title}
      pending={pending}
      questions={item.asks.map(({ id, text: asked, options, many }) => ({
        ...{ key: id, many, text: text(asked) || item.title },
        options: options.map(({ id, label, help }) => ({
          ...{ value: id, label: text(label) },
          description: help === undefined ? undefined : text(help),
        })),
      }))}
      onAnswer={async (answers) => {
        setPending(true)
        await run({
          payload: {
            ...{ plugin: item.plugin, id: item.id },
            answer: Object.fromEntries(
              Object.entries(answers).map(([key, { picked, other }]) => [
                key,
                { options: picked, words: other.trim() },
              ]),
            ),
          },
        })
        setPending(false)
      }}
    />
  )
}
