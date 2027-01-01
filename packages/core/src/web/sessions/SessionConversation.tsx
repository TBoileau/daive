import { useLoadable, useRun } from "@daive/sdk/web"
import {
  AsyncContent,
  Chip,
  Composer,
  Conversation,
  IconButton,
  ListSkeleton,
  Loadable,
  Message,
  Select,
  Thinking,
  toast,
} from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { useAtom } from "@effect/atom-react"
import { AsyncResult, Atom } from "effect/reactivity"
import { Brain, ImageIcon, ImagePlus, ShieldCheck } from "lucide-react"
import { type ReactNode, useCallback, useRef, useState } from "react"
import { MODELS } from "../../shared/models.ts"
import { IMAGE_TYPES, MODES, type Session, type ThreadEntry } from "../../shared/sessions.ts"
import { SessionsMessages } from "../../shared/sessionsMessages.ts"
import { SayContext } from "../templates/say.ts"
import { WithReferences } from "./Cited.tsx"
import { client, commandsAtom, draftAtom, followDave, threadAtom } from "./client.ts"
import { type PickedImage, readImage, refusalOf } from "./images.ts"
import { useComposerReferences } from "./references.ts"
import { SessionRequests } from "./SessionRequests.tsx"
import { ThreadView } from "./ThreadView.tsx"

export interface SessionConversationProps {
  readonly id: string
  /** Shown while nothing was said; given how to say something. */
  readonly empty?: ((say: (text: string) => void) => ReactNode) | undefined
}

/** A session, whole: what was said, what it asks, and where I write. */
export const SessionConversation = ({ id, empty }: SessionConversationProps) => {
  const t = useT(SessionsMessages)
  const { state, value, retry } = useLoadable(threadAtom(id))
  const { session = null, entries = null } = value ?? {}
  return (
    <AsyncContent
      fill
      state={
        state._tag === "Failed"
          ? state
          : session === null || entries === null
            ? Loadable.loading
            : Loadable.ready({ session, entries })
      }
      skeleton={
        <div className="p-4">
          <ListSkeleton rows={4} />
        </div>
      }
      errorTitle={t("sessionUnreadable")}
      onRetry={retry}
    >
      {(read) =>
        read.session === null || read.entries === null ? null : (
          <WithReferences key={id}>
            <Talk session={read.session} entries={read.entries} empty={empty} />
          </WithReferences>
        )
      }
    </AsyncContent>
  )
}

/** What is on its way: waking a session up takes a moment. */
interface Sending {
  readonly text: string
  /** How many things I had said before. */
  readonly after: number
}

const saidIn = (entries: ReadonlyArray<ThreadEntry>) =>
  entries.filter(({ kind }) => kind === "me").length

const Talk = ({
  session,
  entries,
  empty,
}: {
  readonly session: Session
  readonly entries: ReadonlyArray<ThreadEntry>
  readonly empty: SessionConversationProps["empty"]
}) => {
  const t = useT(SessionsMessages)
  const text = useText()
  const { id, origin, state } = session
  const isDave = origin === "dave"
  const [draft, setDraft] = useAtom(draftAtom(id))
  const [images, setImages] = useState<ReadonlyArray<PickedImage>>([])
  const [sending, setSending] = useState<Sending | null>(null)
  const { run: send } = useRun(client.mutation("SendMessage"))
  const { run: interrupt } = useRun(client.mutation("InterruptSession"))
  const say = async (text: string) => {
    const given = images
    if (isDave) followDave(id)
    setDraft("")
    setImages([])
    setSending({ text, after: saidIn(entries) })
    const done = await send({
      payload: {
        id,
        text,
        images: given.map(({ type, data }) => ({ type, data })),
        page: isDave ? { href: location.pathname + location.search, title: document.title } : null,
      },
    })
    setSending(null)
    if (done !== null) return
    // It was not heard: it goes back where it was typed, before what was typed since.
    setDraft((since) => [text, since].filter(Boolean).join("\n"))
    setImages((since) => [...given, ...since])
  }
  // What I pick in a template says so, and leaves what I am writing as it is.
  const reply = useCallback(
    async (text: string) => {
      if (isDave) followDave(id)
      return (await send({ payload: { id, text, images: [], page: null, drawn: true } })) !== null
    },
    // `send` is made again each time, and does the same.
    [id, isDave],
  )
  const addFiles = async (files: ReadonlyArray<File>) => {
    for (const file of files) {
      const refusal = refusalOf(file)
      if (refusal !== null) toast({ tone: "danger", title: t(refusal, { name: file.name }) })
    }
    const read = await Promise.all(files.filter((file) => refusalOf(file) === null).map(readImage))
    setImages((now) => [...now, ...read])
  }
  const author = t(isDave ? "dave" : "claude")
  const onItsWay = sending !== null && saidIn(entries) <= sending.after ? sending : null
  return (
    <Conversation
      aria-label={session.title || author}
      footer={
        <div className="flex flex-col gap-3">
          <SessionRequests session={session} />
          <Composer
            value={draft}
            onChange={setDraft}
            onSend={(text) => void say(text)}
            busy={state === "working" || onItsWay !== null}
            onStop={onItsWay === null ? () => void interrupt({ payload: { id } }) : undefined}
            placeholder={t(isDave ? "askDave" : "askClaude")}
            canSendEmpty={images.length > 0}
            {...useComposerReferences(id)}
            commands={useCommands(id, draft.startsWith("/"))}
            onFiles={(files) => void addFiles(files)}
            attachments={
              images.length === 0
                ? undefined
                : images.map(({ name }, index) => (
                    <Chip
                      key={`${index}-${name}`}
                      icon={ImageIcon}
                      removeLabel={t("removeImage", { name })}
                      onRemove={() => setImages((now) => now.filter((_, at) => at !== index))}
                    >
                      {name}
                    </Chip>
                  ))
            }
            tools={<Tools session={session} onFiles={(files) => void addFiles(files)} />}
          />
        </div>
      }
    >
      {entries.length === 0 && onItsWay === null && empty !== undefined
        ? empty((text) => void say(text))
        : null}
      <SayContext value={reply}>
        <ThreadView entries={entries} author={author} working={state === "working"} />
      </SayContext>
      {session.waits.map((why, index) => (
        <Message key={`${index}`} from="system" author="">
          {text(why)}
        </Message>
      ))}
      {onItsWay === null ? null : (
        <>
          <Message from="user" author={t("me")}>
            <span className="break-words whitespace-pre-wrap">{onItsWay.text}</span>
          </Message>
          <Thinking active />
        </>
      )}
    </Conversation>
  )
}

const NOT_ASKED: ReturnType<typeof commandsAtom> = Atom.make(AsyncResult.initial())
/** The commands of a session, asked once one is typed. */
const useCommands = (id: string, typed: boolean) => {
  const [asked, setAsked] = useState(false)
  if (typed && !asked) setAsked(true)
  return useLoadable(asked ? commandsAtom(id) : NOT_ASKED).value
}

const MODEL_DEFAULT = "default"
const Tools = ({
  session: { id, model, mode, origin },
  onFiles,
}: {
  readonly session: Session
  readonly onFiles: (files: ReadonlyArray<File>) => void
}) => {
  const t = useT(SessionsMessages)
  const text = useText()
  const picker = useRef<HTMLInputElement>(null)
  const { run: setModel } = useRun(client.mutation("SetSessionModel"))
  const { run: setMode } = useRun(client.mutation("SetSessionMode"))
  const models = [{ value: MODEL_DEFAULT, label: t("modelDefault") }, ...MODELS]
  return (
    <>
      <input
        ref={picker}
        type="file"
        multiple
        hidden
        accept={IMAGE_TYPES.join(",")}
        onChange={(event) => {
          onFiles([...(event.target.files ?? [])])
          // The same one may be picked again.
          event.target.value = ""
        }}
      />
      <IconButton
        icon={ImagePlus}
        size="sm"
        label={t("attachImages")}
        onClick={() => picker.current?.click()}
      />
      <Select
        size="sm"
        icon={Brain}
        aria-label={t("model")}
        value={model ?? MODEL_DEFAULT}
        onChange={(value) =>
          void setModel({ payload: { id, model: value === MODEL_DEFAULT ? null : value } })
        }
        // One that was picked elsewhere is none of these.
        options={
          model === null || models.some(({ value }) => value === model)
            ? models
            : [...models, { value: model, label: model }]
        }
      />
      {/* What Dave may do without asking is in his settings. */}
      {origin === "dave" ? null : (
        <Select
          size="sm"
          icon={ShieldCheck}
          aria-label={t("mode")}
          value={mode}
          onChange={(next) => void setMode({ payload: { id, mode: next } })}
          options={MODES.map(({ value, label }) => ({ value, label: text(label) }))}
        />
      )}
    </>
  )
}
