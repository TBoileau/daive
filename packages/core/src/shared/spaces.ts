import { Text } from "@daive/sdk/i18n"
import {
  definePlugin,
  Failure,
  FileProblems,
  personal,
  reads,
  TemplateValues,
  WaitingItem,
  WasVersion,
  writes,
} from "@daive/sdk/plugin"
import {
  HomeCell,
  ItemRef,
  SPACES,
  StoreFilter,
  Subject,
  SubjectKindInfo,
  SubjectRef,
  WorkState,
} from "@daive/sdk/work"
import { Schema } from "effect"
import { Rpc, RpcGroup } from "effect/rpc"
import { HomePlace, HomeTemplate } from "./home.ts"
import { SpacesMessages } from "./spacesMessages.ts"

/** A view of a store whose items are in the space, whatever its subjects are. */
export const ViewRef = Schema.Struct({ store: Schema.String, view: Schema.String })
export type ViewRef = typeof ViewRef.Type

/** The one number on its button. `view`: how many of its items are in that view. */
export const SpaceCount = Schema.Union([
  Schema.Struct({ type: Schema.Literals(["none", "waiting", "progress"]) }),
  Schema.Struct({ type: Schema.Literal("view"), ...ViewRef.fields }),
])
export type SpaceCount = typeof SpaceCount.Type

/** A page of mine in a space: templates I place, or one template that is the whole page. */
export const SpacePage = Schema.Struct({
  id: Schema.String,
  name: Schema.NonEmptyString,
  icon: Schema.String,
  whole: Schema.NullOr(Schema.Struct({ template: Schema.String, inputs: TemplateValues })),
  templates: Schema.Array(HomeTemplate),
})
export type SpacePage = typeof SpacePage.Type

/** The pages each space has: no page of mine takes their name. */
export const HOME_PAGE = "home"
export const ORCHESTRATOR_PAGE = "orchestrator"
export const SETTINGS_PAGE = "settings"
export const OWN_PAGES: ReadonlyArray<string> = [HOME_PAGE, ORCHESTRATOR_PAGE, SETTINGS_PAGE]

/** A space as the project keeps it: `daive/spaces/<id>.json`. What lets it act is never there. */
export const Space = Schema.Struct({
  name: Schema.NonEmptyString,
  /** The name of a lucide icon, and one of the colors of the buttons. */
  icon: Schema.String,
  color: Schema.NullOr(Schema.String),
  count: SpaceCount,
  subjects: Schema.Array(SubjectRef),
  views: Schema.Array(ViewRef),
  /** In their order: a page by its id, an entry of Daive by its address, `/issues`. */
  menu: Schema.Array(Schema.String),
  home: Schema.Array(HomeTemplate),
  pages: Schema.Array(SpacePage),
})
export type Space = typeof Space.Type

/** What a session or anything the space follows asked, decided or did, for its orchestrator. */
export const News = Schema.Struct({
  id: Schema.String,
  at: Schema.Number,
  /**
   * `event`: of a plugin. `asks`: something waits for an answer. `ended`: a session stopped
   * working, a run is over. `person`: what I said or changed.
   */
  kind: Schema.Literals(["event", "asks", "ended", "person"]),
  title: Schema.String,
  data: Schema.Json,
})
export type News = typeof News.Type

/** A question of the orchestrator itself: it goes on meanwhile. */
export const OwnQuestion = Schema.Struct({
  id: Schema.String,
  at: Schema.Number,
  title: Schema.String,
  why: Schema.String,
  context: Schema.String,
  shows: Schema.NullOr(Schema.Struct({ template: Schema.String, inputs: TemplateValues })),
  options: Schema.Array(Schema.String),
  many: Schema.Boolean,
})

/** A template on the page of the orchestrator, which picked it and filled it. */
export const DeskTemplate = Schema.Struct({
  id: Schema.String,
  template: Schema.String,
  name: Text,
  inputs: TemplateValues,
  /** I keep it where it is: the orchestrator does not take it away. */
  pinned: Schema.Boolean,
})

export const TRACKING_TONES = [
  "neutral",
  "working",
  "waiting",
  "warning",
  "success",
  "danger",
  "info",
] as const
export const TrackingLook = Schema.Literals(["list", "board", "steps"])
export const TrackedPlace = Schema.Struct({ key: Schema.String, state: Schema.String })
export type TrackedPlace = typeof TrackedPlace.Type
/** What the orchestrator follows, in the order it is done, and how it shows it. */
export const Tracking = Schema.Struct({
  look: TrackingLook,
  states: Schema.Array(
    Schema.Struct({
      id: Schema.String,
      label: Schema.String,
      /** The name of a lucide icon. */
      icon: Schema.String,
      tone: Schema.Literals(TRACKING_TONES),
    }),
  ),
  items: Schema.Array(
    Schema.Struct({
      ...TrackedPlace.fields,
      title: Schema.String,
      href: Schema.NullOr(Schema.String),
      note: Schema.String,
    }),
  ),
})
export type Tracking = typeof Tracking.Type

/** What it decided without me, until I have read it. */
export const Decision = Schema.Struct({
  id: Schema.String,
  at: Schema.Number,
  title: Schema.String,
  reason: Schema.String,
  about: Schema.NullOr(Schema.Struct({ label: Schema.String, href: Schema.String })),
  correction: Schema.NullOr(Schema.String),
})
export type Decision = typeof Decision.Type

/** What I say of what the orchestrator does: kept on this computer, so a pull allows nothing. */
export const Orders = Schema.Struct({
  /** What it hands over to me, in a sentence of mine; empty for what Daive says. */
  critical: Schema.String,
  /** What it may start without asking: `session`, `agent/review`, `script/tidy`. */
  starts: Schema.Array(Schema.String),
  /** What it may accept and do without asking: `issues.comment`, `Edit`, `Bash(git status:*)`. */
  accepts: Schema.Array(Schema.String),
  /** How much of the 5-hour limit it may use with all it starts, in percent; `null` for no end. */
  limit: Schema.NullOr(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 100 }))),
})
export type Orders = typeof Orders.Type

/** What starts a session, among what is ticked in `starts`. */
export const START_SESSION = "session"
/** Says yes to the plan of a session, which asks for each change then. Among `accepts`. */
export const ACCEPT_PLANS = "plans"

const Paused = Schema.Struct({
  since: Schema.Number,
  /** Why, when it is not me. */
  reason: Schema.NullOr(Text),
  /** The sessions that were working: they go on once it is over. */
  sessions: Schema.Array(Schema.String),
})

/** What this computer knows of a space. */
export const SpaceState = Schema.Struct({
  archived: Schema.Boolean,
  standby: Schema.NullOr(Paused),
  /** The conversation of its orchestrator. */
  session: Schema.NullOr(Schema.String),
  /** What I answered to what its templates ask, by what they ask: see `inputKey`. */
  answers: Schema.Record(Schema.String, Schema.Json),
  orders: Orders,
  /** What was ticked, as it was then: a file that changed since has to be ticked again. */
  marks: Schema.Record(Schema.String, Schema.String),
  /** How much of the 5-hour limit it used, and when that one ends. */
  spent: Schema.Struct({ used: Schema.Number, resetsAt: Schema.NullOr(Schema.Number) }),
  /** What its orchestrator was not told yet. */
  news: Schema.Array(News),
  /** What it was told and may not have read yet: it is told again if Daive stops before. */
  told: Schema.optionalKey(Schema.Array(News)),
  /** What it waits for me to let it do, by a key: its tools. */
  waits: Schema.optionalKey(Schema.Record(Schema.String, Schema.String)),
  questions: Schema.Array(OwnQuestion),
  templates: Schema.Array(DeskTemplate),
  tracking: Schema.NullOr(Tracking),
  decisions: Schema.Array(Decision),
})
export type SpaceState = typeof SpaceState.Type

/** What its orchestrator is at, as its button says it. */
export const SpaceActivity = Schema.Literals(["quiet", "working", "waiting", "standby"])
export type SpaceActivity = typeof SpaceActivity.Type

/** Something that waits for me in a space. */
export const SpaceWaiting = Schema.Struct({
  plugin: Schema.String,
  ...WaitingItem.fields,
  /** What the orchestrator says of why it is mine to answer; empty when it came to me by itself. */
  why: Schema.String,
  /** Something stands still until I answer. The rest is only mine to do. */
  blocks: Schema.Boolean,
})
export type SpaceWaiting = typeof SpaceWaiting.Type

export const ListedSpace = Schema.Struct({
  ...Space.fields,
  id: Schema.String,
  version: Schema.String,
  archived: Schema.Boolean,
  activity: SpaceActivity,
  /** The number of its button; `null` without one. */
  counted: Schema.NullOr(Schema.Struct({ value: Schema.Number, of: Schema.NullOr(Schema.Number) })),
  waiting: Schema.Array(SpaceWaiting),
  /** Nothing is left to do in its subjects: it can be archived. */
  over: Schema.Boolean,
  answers: SpaceState.fields.answers,
  /** What its subjects hold: what fills the inputs of its templates. */
  about: Schema.Array(StoreFilter),
})
export type ListedSpace = typeof ListedSpace.Type

/** Something that works in a space: a session, a run. */
export const SpaceRunning = Schema.Struct({
  type: Schema.Literals(["session", "run"]),
  id: Schema.String,
  title: Schema.String,
  href: Schema.String,
  state: WorkState,
  at: Schema.Number,
})
export type SpaceRunning = typeof SpaceRunning.Type

/** The page of its orchestrator. */
export const Desk = Schema.Struct({
  session: SpaceState.fields.session,
  /** What the orchestrator itself is at; `null` while it was never told anything. */
  state: Schema.NullOr(WorkState),
  standby: Schema.NullOr(Schema.Struct({ since: Schema.Number, reason: Schema.NullOr(Text) })),
  /** How many things it was not told yet. */
  queued: Schema.Number,
  waiting: Schema.Array(SpaceWaiting),
  running: Schema.Array(SpaceRunning),
  templates: SpaceState.fields.templates,
  tracking: SpaceState.fields.tracking,
  decisions: SpaceState.fields.decisions,
  orders: Orders,
  /** How much of the 5-hour limit it used. */
  spent: Schema.Number,
})
export type Desk = typeof Desk.Type

/** Something in a space, and what puts it there. */
export const SpaceItem = Schema.Struct({
  ...ItemRef.fields,
  title: Schema.String,
  href: Schema.String,
  over: Schema.NullOr(Schema.Boolean),
  /** `linked`: only what it is tied to is in the space. */
  by: Schema.Literals(["subject", "view", "linked"]),
})
export type SpaceItem = typeof SpaceItem.Type

export { SPACES }
export const spaceHref = (id: string, page: string = HOME_PAGE) =>
  page === HOME_PAGE
    ? `/spaces/${encodeURIComponent(id)}`
    : `/spaces/${encodeURIComponent(id)}/${encodeURIComponent(page)}`
/** No id starts with a `+`: they are made from a name. */
export const NEW_SPACE = "/spaces/+new"

const words = SpacesMessages.text
const byId = { id: Schema.String }
const onPage = { ...byId, page: Schema.String }

const { home: _, pages: __, ...composed } = Space.fields
/** What is said of a space without its pages. */
export const ComposedSpace = Schema.Struct(composed)
export type ComposedSpace = typeof ComposedSpace.Type

/** What I work on, all in one place: part of the core, built as any plugin. */
export const spaces = definePlugin(SPACES, {
  name: words("spaces"),
  description: words("description"),
  settings: {
    notify: {
      kind: "toggle",
      label: words("notify"),
      help: words("notifyHint"),
      initial: true,
    },
  },
  rpcs: RpcGroup.make(
    Rpc.make("ListSpaces", {
      success: Schema.Struct({
        spaces: Schema.Array(ListedSpace),
        problems: FileProblems,
      }),
    }).pipe(
      reads(
        "The spaces: what each is about, its menu, its pages and its button, and what waits for the person in it.",
      ),
    ),
    Rpc.make("ListSubjects", {
      success: Schema.Struct({
        kinds: Schema.Array(SubjectKindInfo),
        subjects: Schema.Array(Subject),
      }),
    }).pipe(reads("What a space can be about: milestones, projects, repositories.")),
    Rpc.make("ListSpaceItems", {
      payload: byId,
      success: Schema.Array(SpaceItem),
      error: Failure,
    }).pipe(reads("The items in a space, with what is linked to them.")),
    Rpc.make("SaveSpace", {
      payload: {
        id: Schema.NullOr(Schema.String),
        was: WasVersion,
        space: ComposedSpace,
      },
      success: Schema.String,
      error: Failure,
    }).pipe(
      writes(
        "Makes a space with a null id, or changes one: its name, icon, color, number, subjects, views and menu. `menu` has the ids of its pages (home, orchestrator, then its own) and addresses of Daive such as /issues. What its orchestrator may do alone is for the person to say, on its settings page. Gives its id.",
      ),
    ),
    Rpc.make("RemoveSpace", { payload: byId, error: Failure }).pipe(
      writes("Deletes a space for everyone who works on the project. Archive it to keep it."),
    ),
    Rpc.make("ArchiveSpace", { payload: byId, error: Failure }).pipe(
      writes("Takes a space out of the bar and stops its orchestrator. It can be opened again."),
    ),
    Rpc.make("ReopenSpace", { payload: byId, error: Failure }).pipe(
      writes("Opens an archived space again, on standby."),
    ),
    Rpc.make("SavePage", {
      payload: {
        ...byId,
        page: Schema.NullOr(Schema.String),
        name: SpacePage.fields.name,
        icon: SpacePage.fields.icon,
        whole: SpacePage.fields.whole,
      },
      success: Schema.String,
      error: Failure,
    }).pipe(
      writes(
        "Adds a page to a space with a null `page`, or changes one. `whole` is the template that is the whole page; null for a page templates are placed on. Gives its id.",
      ),
    ),
    Rpc.make("RemovePage", { payload: onPage, error: Failure }).pipe(
      writes("Removes a page of a space, and what was placed on it."),
    ),
    Rpc.make("PlaceOnPage", {
      payload: {
        ...onPage,
        template: Schema.String,
        inputs: TemplateValues,
        at: Schema.optionalKey(HomeCell),
      },
      success: Schema.String,
      error: Failure,
    }).pipe(
      writes(
        "Places a template on a page of a space, `home` being its first. Inputs that its subjects say, or that were answered, are left out. Gives its id there.",
      ),
    ),
    Rpc.make("ChangeOnPage", {
      payload: { ...onPage, placed: Schema.String, inputs: TemplateValues },
      error: Failure,
    }).pipe(writes("Replaces all the inputs of a template placed on a page of a space.")),
    Rpc.make("ArrangePage", {
      payload: { ...onPage, places: Schema.Array(HomePlace) },
      error: Failure,
    }).pipe(writes("Moves and resizes templates of a page of a space. The others make room.")),
    Rpc.make("TakeOffPage", {
      payload: { ...onPage, placed: Schema.String },
      error: Failure,
    }).pipe(writes("Takes a template off a page of a space.")),
    Rpc.make("PutBackOnPage", {
      payload: { ...onPage, placed: Schema.String },
      error: Failure,
    }).pipe(writes("Puts back a template that was taken off a page of a space.")),
    Rpc.make("AnswerInput", {
      payload: { ...byId, key: Schema.String, value: Schema.Json },
      error: Failure,
    }).pipe(
      writes(
        "Answers for the whole space what its templates ask `once`: `reference person`, `view issues.issues`, `value issues.issues milestone`.",
      ),
    ),
    Rpc.make("ReadDesk", { payload: byId, success: Desk, error: Failure }).pipe(
      reads(
        "What the orchestrator of a space is at: what waits for the person, what runs, what it tracks, what it decided and what it spent.",
      ),
    ),
    /** What may run alone is a person's to say. */
    Rpc.make("SetOrders", { payload: { ...byId, orders: Orders }, error: Failure }).pipe(
      personal(),
    ),
    Rpc.make("SetStandby", {
      payload: { ...byId, on: Schema.Boolean },
      error: Failure,
    }).pipe(
      writes(
        "Pauses all that works in a space, or lets it go on. What happens meanwhile is kept for its orchestrator.",
      ),
    ),
    Rpc.make("TellOrchestrator", {
      payload: { ...byId, text: Schema.NonEmptyString },
      error: Failure,
    }).pipe(writes("Says something to the orchestrator of a space.")),
    Rpc.make("MoveTracked", {
      payload: { ...byId, places: Schema.Array(TrackedPlace) },
      error: Failure,
    }).pipe(writes("Puts what an orchestrator tracks in another order or state. It is told.")),
    Rpc.make("SetTrackingLook", {
      payload: { ...byId, look: TrackingLook },
      error: Failure,
    }).pipe(writes()),
    Rpc.make("PinOnDesk", {
      payload: { ...byId, placed: Schema.String, pinned: Schema.Boolean },
      error: Failure,
    }).pipe(writes()),
    Rpc.make("TakeOffDesk", {
      payload: { ...byId, placed: Schema.String },
      error: Failure,
    }).pipe(writes()),
    Rpc.make("CorrectDecision", {
      payload: { ...byId, decision: Schema.String, words: Schema.NonEmptyString },
      error: Failure,
    }).pipe(personal()),
    Rpc.make("SeeDecisions", {
      payload: { ...byId, decisions: Schema.Array(Schema.String) },
      error: Failure,
    }).pipe(personal()),
  ),
})
