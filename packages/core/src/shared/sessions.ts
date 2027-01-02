import { Text } from "@daive/sdk/i18n"
import { definePlugin, Failure, personal, reads, TemplateValues, writes } from "@daive/sdk/plugin"
import { ItemRef, WorkState } from "@daive/sdk/work"
import { Schema } from "effect"
import { Rpc, RpcGroup } from "effect/rpc"
import { MODEL_OPTIONS } from "./models.ts"
import { SessionsMessages } from "./sessionsMessages.ts"
import { TemplateMessages } from "./templateMessages.ts"

/** How much Claude Code does before it asks me, by its own names. */
export const SessionMode = Schema.Literals(["default", "acceptEdits", "plan", "auto"])
export type SessionMode = typeof SessionMode.Type

const said = { id: Schema.String, at: Schema.NullOr(Schema.Number) }

/** What is said in a session without me: by another one, or by a run it started that is over. */
export const Told = Schema.Struct({
  from: Schema.Struct({
    /** `daive`: what happened, for an orchestrator. */
    type: Schema.Literals(["session", "run", "daive"]),
    /** As it is cited: `@run/1f2e3d4c`. */
    id: Schema.String,
    name: Schema.String,
  }),
  /** How a run ended; `null` when it is words. */
  ended: Schema.NullOr(Schema.Literals(["done", "failed", "stopped"])),
  text: Schema.String,
})
export type Told = typeof Told.Type

/** One thing of a conversation. It may come again under the same id, further along. */
export const ThreadEntry = Schema.Union([
  Schema.Struct({
    kind: Schema.Literal("me"),
    ...said,
    text: Schema.String,
    /** How many images go with it. */
    images: Schema.Number,
  }),
  Schema.Struct({ kind: Schema.Literal("told"), ...said, ...Told.fields }),
  Schema.Struct({
    kind: Schema.Literal("claude"),
    ...said,
    text: Schema.String,
    writing: Schema.Boolean,
  }),
  Schema.Struct({
    kind: Schema.Literal("thinking"),
    ...said,
    text: Schema.String,
    /** How long it took; `null` while it goes on, or when nobody measured it. */
    ms: Schema.NullOr(Schema.Number),
    writing: Schema.Boolean,
  }),
  Schema.Struct({
    kind: Schema.Literal("tool"),
    ...said,
    /** `Bash`, `issues.comment` */
    tool: Schema.String,
    /** As JSON. */
    input: Schema.String,
    /** On what, in short: a path, a command. */
    target: Schema.String,
    status: Schema.Literals(["running", "done", "failed"]),
    output: Schema.String,
  }),
  Schema.Struct({
    kind: Schema.Literal("note"),
    ...said,
    tone: Schema.Literals(["quiet", "danger"]),
    text: Text,
  }),
])
export type ThreadEntry = typeof ThreadEntry.Type

/** The template an answer shows, as the tool that showed it says it. */
export const Shown = Schema.Struct({
  template: Schema.String,
  inputs: TemplateValues,
  /** What it showed then, in a sentence; empty when nothing was said of it. */
  now: Schema.String,
})
export type Shown = typeof Shown.Type

const asks = { id: Schema.String, at: Schema.Number }

/** What a session waits for me to say. */
export const SessionRequest = Schema.Union([
  Schema.Struct({
    kind: Schema.Literal("permission"),
    ...asks,
    tool: Schema.String,
    about: Text,
    input: Schema.String,
    /** How far “always” goes: this one from any session, in this conversation or space, or a rule. */
    scope: Schema.Literals(["start", "this", "here", "space", "rules"]),
    /** What “always” would allow from then on. */
    always: Schema.Array(Schema.String),
  }),
  Schema.Struct({
    kind: Schema.Literal("question"),
    ...asks,
    questions: Schema.Array(
      Schema.Struct({
        header: Schema.String,
        text: Schema.String,
        many: Schema.Boolean,
        options: Schema.Array(Schema.Struct({ label: Schema.String, description: Schema.String })),
      }),
    ),
  }),
  Schema.Struct({ kind: Schema.Literal("plan"), ...asks, plan: Schema.String }),
])
export type SessionRequest = typeof SessionRequest.Type

/** What I say to a request. */
export const SessionAnswer = Schema.Union([
  Schema.Struct({ type: Schema.Literals(["yes", "always"]) }),
  /** With what to do instead, if anything. */
  Schema.Struct({ type: Schema.Literal("no"), words: Schema.String }),
  /** By the text of each question. */
  Schema.Struct({
    type: Schema.Literal("answers"),
    answers: Schema.Record(Schema.String, Schema.String),
  }),
  Schema.Struct({ type: Schema.Literal("approved"), mode: SessionMode }),
])
export type SessionAnswer = typeof SessionAnswer.Type

/** What is kept of a session: what it said is in the transcript of Claude Code. */
export const KeptSession = Schema.Struct({
  /** The one Claude Code knows it by. */
  id: Schema.String,
  /** Empty until something is said in it. */
  title: Schema.String,
  /** `dave`: the one that helps me with Daive itself. `space`: the orchestrator of a space. */
  origin: Schema.Literals(["me", "dave", "space"]),
  /** The space it is the orchestrator of, or whose orchestrator started it. */
  space: Schema.optionalKey(Schema.String),
  item: Schema.NullOr(
    Schema.Struct({ ...ItemRef.fields, title: Schema.String, href: Schema.String }),
  ),
  workspace: Schema.NullOr(Schema.String),
  folder: Schema.String,
  branch: Schema.NullOr(Schema.String),
  model: Schema.NullOr(Schema.String),
  mode: SessionMode,
  createdAt: Schema.Number,
  /** When something was last said in it. */
  lastAt: Schema.Number,
  /** It is in the bar on the right, and in Multiplex. */
  open: Schema.Boolean,
  /** Something was said in it: there is a transcript to read. */
  begun: Schema.Boolean,
  /** The runs it started and was not told the end of. */
  awaits: Schema.optionalKey(Schema.Array(Schema.String)),
  /** What came while it waited for me: it is read with my next message. */
  unheard: Schema.optionalKey(Schema.Array(Told)),
  /** Why it did not go on by itself. */
  held: Schema.optionalKey(Text),
})
export type KeptSession = typeof KeptSession.Type

/** The space it is the orchestrator of. */
export const followedBy = ({ origin, space }: Pick<KeptSession, "origin" | "space">) =>
  origin === "space" ? (space ?? null) : null

const { awaits: _, unheard: __, held: ___, ...shownFields } = KeptSession.fields
export const Session = Schema.Struct({
  ...shownFields,
  /** What it says of what waits for my next message. */
  waits: Schema.Array(Text),
  state: WorkState,
  requests: Schema.Array(SessionRequest),
})
export type Session = typeof Session.Type

/** What a page that shows a session hears. */
export const SessionNews = Schema.Union([
  Schema.Struct({ type: Schema.Literal("thread"), entries: Schema.Array(ThreadEntry) }),
  Schema.Struct({ type: Schema.Literal("entry"), entry: ThreadEntry }),
  Schema.Struct({ type: Schema.Literal("session"), session: Session }),
  /** Dave shows me a page. */
  Schema.Struct({ type: Schema.Literal("show"), href: Schema.String }),
])
export type SessionNews = typeof SessionNews.Type

export const IMAGE_TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp"] as const

export const SessionImage = Schema.Struct({
  type: Schema.Literals(IMAGE_TYPES),
  /** In base64. */
  data: Schema.String.check(Schema.isMaxLength(7_000_000)),
})
export type SessionImage = typeof SessionImage.Type

export const SessionCommand = Schema.Struct({
  name: Schema.String,
  description: Schema.String,
  hint: Schema.String,
})
export type SessionCommand = typeof SessionCommand.Type

export const sessionHref = (id: string) => `/sessions/${id}`
export const MULTIPLEX = "/sessions/multiplex"

const byId = { id: Schema.String }
const words = SessionsMessages.text

/** How much a session does before it asks. */
export const MODES = [
  { value: "default", label: words("modeDefault") },
  { value: "acceptEdits", label: words("modeEdits") },
  { value: "plan", label: words("modePlan") },
  { value: "auto", label: words("modeAuto") },
] as const satisfies ReadonlyArray<{ readonly value: SessionMode; readonly label: Text }>

const about = TemplateMessages.text
const theSession = { kind: "reference", of: "session", label: words("session") } as const

/** Conversations with Claude, Dave and Multiplex: part of the core, built as any plugin. */
export const sessions = definePlugin("sessions", {
  name: words("sessions"),
  description: words("description"),
  settings: {
    model: {
      kind: "choice",
      label: words("model"),
      help: words("modelHint"),
      initial: "default",
      options: [{ value: "default", label: words("modelDefault") }, ...MODEL_OPTIONS],
    },
    mode: {
      kind: "choice",
      label: words("mode"),
      help: words("modeHint"),
      initial: "default",
      options: [...MODES],
    },
    mine: {
      kind: "toggle",
      label: words("mine"),
      help: words("mineHint"),
      initial: true,
    },
    sleepAfter: {
      kind: "number",
      label: words("sleepAfter"),
      help: words("sleepAfterHint"),
      unit: words("minutes"),
      initial: 30,
      min: 1,
      max: 1440,
    },
    goesOn: {
      kind: "number",
      group: words("alone"),
      label: words("goesOn"),
      help: words("goesOnHint"),
      unit: words("times"),
      initial: 24,
      min: 0,
      max: 1000,
    },
    goesOnQuota: {
      kind: "number",
      group: words("alone"),
      label: words("goesOnQuota"),
      help: words("goesOnQuotaHint"),
      unit: words("percent"),
      initial: 25,
      min: 1,
      max: 100,
    },
    dave: {
      kind: "choice",
      group: words("dave"),
      label: words("daveWrites"),
      help: words("daveWritesHint"),
      initial: "ask",
      options: [
        { value: "ask", label: words("daveAsks") },
        { value: "allow", label: words("daveDoes") },
      ],
    },
  },
  templates: {
    session: {
      ...{ name: about("session"), description: about("sessionHint"), icon: "messages-square" },
      when: "To follow one session: where it is at, what it said last, what it asks the person.",
      inputs: { session: theSession },
      ...{ least: { w: 4, h: 3 }, size: { w: 6, h: 5 } },
    },
    request: {
      ...{ name: about("request"), description: about("requestHint"), icon: "circle-help" },
      when: "To show only what one session asks the person: a question, a permission, a plan.",
      inputs: { session: theSession },
      ...{ least: { w: 4, h: 3 }, size: { w: 6, h: 4 } },
    },
    changes: {
      ...{ name: about("changes"), description: about("changesHint"), icon: "file-diff" },
      when: "To show what one session changed in the files.",
      inputs: { session: theSession },
      ...{ least: { w: 4, h: 3 }, size: { w: 8, h: 6 } },
    },
  },
  rpcs: RpcGroup.make(
    Rpc.make("ListSessions", { success: Schema.Array(Session) }).pipe(
      reads("The sessions of Claude, those that are open first in the order of the person."),
    ),
    Rpc.make("WatchSession", {
      payload: byId,
      success: SessionNews,
      error: Failure,
      stream: true,
    }).pipe(reads()),
    Rpc.make("SendMessage", {
      payload: {
        ...byId,
        text: Schema.String,
        images: Schema.Array(SessionImage),
        /** The page I look at, for Dave. */
        page: Schema.NullOr(Schema.Struct({ href: Schema.String, title: Schema.String })),
        /** I picked or filled in what Claude drew: the words are its own, so they cite nothing. */
        drawn: Schema.optionalKey(Schema.Boolean),
      },
      error: Failure,
    }).pipe(writes("Says something in a session, which wakes up if it sleeps.")),
    Rpc.make("InterruptSession", { payload: byId, error: Failure }).pipe(
      writes("Stops what a session is doing. It can be talked to again."),
    ),
    Rpc.make("AnswerSession", {
      payload: { ...byId, request: Schema.String, answer: SessionAnswer },
      error: Failure,
    }).pipe(personal()),
    Rpc.make("RenameSession", {
      payload: { ...byId, title: Schema.NonEmptyString },
      error: Failure,
    }).pipe(writes()),
    Rpc.make("SetSessionModel", {
      payload: { ...byId, model: Schema.NullOr(Schema.String) },
      error: Failure,
    }).pipe(writes("Changes the model of a session: opus, sonnet, haiku, or null.")),
    Rpc.make("SetSessionMode", { payload: { ...byId, mode: SessionMode }, error: Failure }).pipe(
      personal(),
    ),
    Rpc.make("OpenSession", { payload: byId, error: Failure }).pipe(
      writes("Puts a session back in the bar on the right and in Multiplex."),
    ),
    Rpc.make("CloseSession", { payload: byId, error: Failure }).pipe(
      writes("Stops a session and takes it out of the bar. It can be opened again."),
    ),
    Rpc.make("RemoveSession", { payload: byId, error: Failure }).pipe(
      writes("Forgets a session. Claude Code keeps its transcript."),
    ),
    Rpc.make("OrderSessions", {
      payload: { ids: Schema.Array(Schema.String) },
      error: Failure,
    }).pipe(writes("The order of the open sessions, in the bar and in Multiplex.")),
    Rpc.make("ListCommands", {
      payload: byId,
      success: Schema.Array(SessionCommand),
      error: Failure,
    }).pipe(reads("What a message of a session may start with: /review.")),
    /** What there is at a path as it is typed, from the folder of a session. */
    Rpc.make("ListPaths", {
      payload: { ...byId, typed: Schema.String },
      success: Schema.Array(Schema.Struct({ path: Schema.String, folder: Schema.Boolean })),
      error: Failure,
    }).pipe(personal()),
    Rpc.make("OpenDave", {
      payload: { fresh: Schema.Boolean },
      success: Schema.String,
      error: Failure,
    }).pipe(personal()),
  ),
})
