import { Text } from "@daive/sdk/i18n"
import {
  definePlugin,
  Failure,
  FileProblems,
  personal,
  reads,
  type TemplateInfo,
  type TemplateSpec,
  templateInfo,
  WasVersion,
  writes,
} from "@daive/sdk/plugin"
import { SchemaFields } from "@daive/sdk/schema"
import {
  Conditions,
  ItemRef,
  type RunnableKindInfo,
  RunPlace,
  StoreField,
  type WorkState,
  WorkTemplatesMessages,
} from "@daive/sdk/work"
import { conditionIsWhole } from "@daive/ui/model"
import { Schema } from "effect"
import { Rpc, RpcGroup } from "effect/rpc"
import { AutomationsMessages } from "./automationsMessages.ts"
import { MODEL_OPTIONS } from "./models.ts"
import { Permission } from "./permission.ts"
import { TemplateMessages } from "./templateMessages.ts"
import { ToolRules } from "./toolRules.ts"

/** The conditions, what starts, and where: a file of the project, `daive/hooks/<id>.json`. */
export const Hook = Schema.Struct({
  name: Schema.String,
  /** `issues.created` */
  event: Schema.String,
  /** On the item it happens to, or on what the event says. */
  conditions: Conditions.check(
    Schema.makeFilter((all) => all.every(conditionIsWhole), {
      // Left out, it would start on what was to be kept from it.
      expected: "a value in each condition",
    }),
  ),
  start: Schema.Struct({
    kind: Schema.String,
    id: Schema.String,
    /** Each may take from the event: `{{title}}`, `{{data.author}}`. */
    inputs: Schema.Record(Schema.String, Schema.Json),
  }),
  /** `null`: the one the rules find for the item. */
  workspace: Schema.NullOr(Schema.String),
  /** `null`: where such an item is worked on, as its store says. */
  place: Schema.NullOr(RunPlace),
})
export type Hook = typeof Hook.Type

/**
 * Whether it listens on this computer. `changed`: its file, or what it starts, is not what I
 * turned on, so it waits for me to look at it.
 */
export const Listening = Schema.Literals(["off", "on", "changed"])
export type Listening = typeof Listening.Type

export const ListedHook = Schema.Struct({
  ...Hook.fields,
  id: Schema.String,
  file: Schema.String,
  version: Schema.String,
  /** A mark of its file and of what it starts. */
  digest: Schema.String,
  listening: Listening,
  /** Why it cannot be turned on. */
  problem: Schema.NullOr(Text),
})
export type ListedHook = typeof ListedHook.Type

/** Whether it runs in a workspace that nothing says: no rule takes an event without an item. */
export const needsWorkspace = (
  { place, workspace }: Pick<Hook, "place" | "workspace">,
  store: string | null,
) => store === null && workspace === null && place !== null && place !== "none"

/** An event of my own, which scripts, agents and I say: `daive/events/<name>.json`. */
export const CustomEvent = Schema.Struct({
  title: Schema.NonEmptyString,
  help: Schema.String,
  data: SchemaFields,
})
export type CustomEvent = typeof CustomEvent.Type

export const EVENT_NAME = /^[a-z][A-Za-z0-9_-]*$/

/** What those of my own are under: `custom.deployed`. */
export const CUSTOM = "custom"
/** The action that says one happens. */
export const EMIT = "emit"

/** A kind of event, and what a hook may put conditions on. */
export const EventType = Schema.Struct({
  type: Schema.String,
  title: Text,
  store: Schema.NullOr(Schema.String),
  fields: Schema.Array(StoreField),
})
export type EventType = typeof EventType.Type

/** Something a plugin lets scripts and agents do, and whether I am asked. */
export const OfferedAction = Schema.Struct({
  /** `issues.comment` */
  id: Schema.String,
  title: Text,
  help: Schema.String,
  effect: Schema.Literals(["read", "write"]),
  permission: Permission,
})
export type OfferedAction = typeof OfferedAction.Type

/** `waiting`: for my yes. `cut`: the run ended while it was being done. */
export const Outcome = Schema.Literals(["waiting", "running", "done", "refused", "failed", "cut"])
export type Outcome = typeof Outcome.Type

export const RunEntry = Schema.Union([
  /** What the agent said, or the script logged. */
  Schema.Struct({
    kind: Schema.Literal("text"),
    id: Schema.String,
    at: Schema.Number,
    text: Schema.String,
  }),
  Schema.Struct({
    kind: Schema.Literal("action"),
    id: Schema.String,
    at: Schema.Number,
    /** `issues.comment`, or a tool of Claude Code: `Bash`. */
    action: Schema.String,
    /** What it changes, and where. */
    about: Text,
    /** What it was asked with, as JSON. */
    input: Schema.String,
    outcome: Outcome,
    /** Why it was refused or failed. */
    problem: Schema.NullOr(Text),
    /** What “always” would allow from then on: `issues.comment`, `Bash(git status:*)`. */
    always: Schema.optionalKey(Schema.Array(Schema.String)),
  }),
])
export type RunEntry = typeof RunEntry.Type
export type ActionEntry = Extract<RunEntry, { readonly kind: "action" }>

export const Happening = Schema.Struct({
  id: Schema.String,
  /** `issues.created` */
  type: Schema.String,
  at: Schema.Number,
  title: Schema.String,
  href: Schema.String,
  data: Schema.Json,
  item: Schema.optionalKey(ItemRef),
})
export type Happening = typeof Happening.Type

/** One as its page lists it: what it is about is for who starts on it. */
const { data: _, ...shown } = Happening.fields
const ShownHappening = Schema.Struct(shown)

/** Who started a run: me, a hook, or a session of Claude that used a tool. */
export const Starter = Schema.Union([
  Schema.Struct({ type: Schema.Literal("me") }),
  Schema.Struct({ type: Schema.Literal("hook"), id: Schema.String, name: Schema.String }),
  Schema.Struct({ type: Schema.Literal("run"), id: Schema.String, name: Schema.String }),
  Schema.Struct({ type: Schema.Literal("session"), id: Schema.String, name: Schema.String }),
])
export type Starter = typeof Starter.Type

const run = {
  id: Schema.String,
  /** `agent`, and which one. */
  kind: Schema.String,
  runnable: Schema.String,
  name: Schema.String,
  by: Starter,
  /** What it works on. */
  item: Schema.NullOr(
    Schema.Struct({ ...ItemRef.fields, title: Schema.String, href: Schema.String }),
  ),
  workspace: Schema.NullOr(Schema.String),
  branch: Schema.NullOr(Schema.String),
  startedAt: Schema.Number,
  endedAt: Schema.NullOr(Schema.Number),
  status: Schema.Literals(["running", "done", "failed", "stopped"]),
}

export const Run = Schema.Struct({
  ...run,
  /** What started it, when something did. */
  event: Schema.NullOr(Happening),
  /** Where it works. */
  folder: Schema.String,
  inputs: Schema.Record(Schema.String, Schema.Json),
  /** What it gave at its end. */
  outputs: Schema.NullOr(Schema.Json),
  problem: Schema.NullOr(Text),
  /** Claude Code judges what it does, and asks me only when it cannot decide. */
  auto: Schema.optionalKey(Schema.Boolean),
  /** Why it could not, though I want it to. */
  autoProblem: Schema.optionalKey(Text),
  entries: Schema.Array(RunEntry),
})
export type Run = typeof Run.Type

/** A run in a list: without what it did, which may be long. */
export const RunSummary = Schema.Struct({
  ...run,
  /** Something waits for my yes. */
  waits: Schema.Boolean,
})
export type RunSummary = typeof RunSummary.Type

/** `always`: this time and the next ones. `auto`: this time, and Claude Code judges the rest. */
export const Answer = Schema.Literals(["yes", "always", "auto", "no"])
export type Answer = typeof Answer.Type

/** Where a run is, as anything that works is shown. */
export const stateOf = ({ status, waits }: Pick<RunSummary, "status" | "waits">): WorkState =>
  status !== "running" ? status : waits ? "asksPermission" : "working"

export const runHref = (id: string) => `/automations/runs/${id}`

/** What of a run waits for my yes. */
export const waitingIn = ({ entries }: Run): ReadonlyArray<ActionEntry> =>
  entries.filter(
    (entry): entry is ActionEntry => entry.kind === "action" && entry.outcome === "waiting",
  )

export const hookHref = (id: string) => `/automations/hooks/${encodeURIComponent(id)}`

/** No id starts with a `+`: they are made from a name. */
export const NEW_HOOK = "/automations/hooks/+new"

const byId = { id: Schema.String }
const words = AutomationsMessages.text

const about = TemplateMessages.text
const theRun = { kind: "reference", of: "run", label: words("oneRun") } as const
const MOST = {
  kind: "number",
  label: WorkTemplatesMessages.text("most"),
  initial: 10,
  min: 1,
  max: 100,
} as const

/** What anything that runs has besides its last runs, which the page of the runs draws. */
export const templatesOfRuns = ({ id, name }: RunnableKindInfo): ReadonlyArray<TemplateInfo> => {
  const inputs = { runnable: { kind: "reference", of: id, label: name } } as const
  const made = (template: string, spec: TemplateSpec) =>
    templateInfo(spec, {
      ...{ id: `${id}.${template}`, from: words("runs"), of: id },
      draws: { plugin: "automations", name: template },
    })
  return [
    made("results", {
      ...{ name: about("results", { kind: name }), description: about("resultsHint") },
      icon: "list-checks",
      when: `To show what one ${id} gave the last times it ran.`,
      inputs: { ...inputs, most: { ...MOST, initial: 3, max: 10 } },
      ...{ least: { w: 3, h: 3 }, size: { w: 6, h: 5 } },
    }),
    made("start", {
      ...{ name: about("start", { kind: name }), description: about("startHint"), icon: "play" },
      when: `To give the person a button that starts one ${id}.`,
      inputs,
      ...{ least: { w: 2, h: 2 }, size: { w: 3, h: 2 } },
    }),
  ]
}

/** Runs, hooks, events and permissions: part of the core, built as any plugin. */
export const automations = definePlugin("automations", {
  name: words("automations"),
  description: words("description"),
  settings: {
    mode: {
      kind: "choice",
      label: words("mode"),
      help: words("modeHint"),
      initial: "ask",
      options: [
        { value: "ask", label: words("modeAsk"), help: words("modeAskHint") },
        { value: "auto", label: words("autoMode"), help: words("modeAutoHint") },
        { value: "refuse", label: words("modeRefuse"), help: words("modeRefuseHint") },
      ],
    },
    readOutside: {
      kind: "choice",
      label: words("readOutside"),
      help: words("readOutsideHint"),
      initial: "ask",
      options: [
        { value: "allow", label: words("allowed") },
        { value: "ask", label: words("asked") },
        { value: "deny", label: words("denied") },
      ],
    },
    model: {
      kind: "choice",
      group: words("agents"),
      label: words("model"),
      help: words("modelHint"),
      initial: "default",
      options: [{ value: "default", label: words("modelDefault") }, ...MODEL_OPTIONS],
    },
    turns: {
      kind: "number",
      group: words("agents"),
      label: words("turns"),
      help: words("turnsHint"),
      initial: 50,
      min: 1,
      max: 500,
    },
    startsAnHour: {
      kind: "number",
      group: words("startAlone"),
      label: words("startsAnHour"),
      help: words("startsAnHourHint"),
      unit: words("anHour"),
      initial: 10,
      min: 1,
      max: 200,
    },
    runsKept: {
      kind: "number",
      group: words("history"),
      label: words("runsKept"),
      help: words("runsKeptHint"),
      initial: 50,
      min: 10,
      max: 500,
    },
    eventsKept: {
      kind: "number",
      group: words("history"),
      label: words("eventsKept"),
      help: words("eventsKeptHint"),
      initial: 200,
      min: 20,
      max: 1000,
    },
  },
  templates: {
    run: {
      ...{ name: about("run"), description: about("runHint"), icon: "play" },
      when: "To follow one run live: where it is at, what it asks the person, then its result.",
      inputs: { run: theRun },
      ...{ least: { w: 4, h: 3 }, size: { w: 6, h: 5 } },
    },
    log: {
      ...{ name: about("log"), description: about("logHint"), icon: "scroll-text" },
      when: "To show all that a run said and did, line by line.",
      inputs: { run: theRun },
      ...{ least: { w: 4, h: 3 }, size: { w: 8, h: 6 } },
    },
    running: {
      ...{ name: about("running"), description: about("runningHint"), icon: "activity" },
      when: "To show all that runs now: agents, scripts and sessions.",
      ...{ least: { w: 3, h: 2 }, size: { w: 6, h: 4 } },
      atHome: {},
    },
    hooks: {
      ...{ name: words("hooks"), description: about("hooksHint"), icon: "webhook" },
      when: "To show the hooks, whether each listens, and what each started last.",
      ...{ least: { w: 4, h: 3 }, size: { w: 6, h: 4 } },
    },
    events: {
      ...{ name: words("events"), description: about("eventsHint"), icon: "zap" },
      when: "To show what happened lately in the plugins.",
      inputs: { most: MOST },
      ...{ least: { w: 3, h: 3 }, size: { w: 6, h: 5 } },
    },
  },
  rpcs: RpcGroup.make(
    Rpc.make("ListHooks", {
      success: Schema.Struct({
        hooks: Schema.Array(ListedHook),
        /** The files that cannot be read, and why. */
        problems: FileProblems,
      }),
    }).pipe(reads("The hooks: an event, conditions, and what it starts.")),
    Rpc.make("SaveHook", {
      payload: {
        /** `null` for a new one. */
        id: Schema.NullOr(Schema.String),
        was: WasVersion,
        hook: Hook,
      },
      success: Schema.String,
      error: Failure,
    }).pipe(
      writes("Creates a hook, or replaces one. It does not listen until the person says so."),
    ),
    Rpc.make("RemoveHook", { payload: byId, error: Failure }).pipe(writes()),
    Rpc.make("TurnHookOn", {
      /** The digest I saw: what changed since then is not turned on. */
      payload: { ...byId, digest: Schema.String },
      error: Failure,
    }).pipe(personal("Lets a hook start by itself. Only the person can.")),
    Rpc.make("TurnHookOff", { payload: byId, error: Failure }).pipe(writes()),
    Rpc.make("ListRuns", { success: Schema.Array(RunSummary) }).pipe(reads("The last runs.")),
    Rpc.make("ReadRun", { payload: byId, success: Run, error: Failure }).pipe(
      reads("A run: what it did, what it gave, why it failed."),
    ),
    Rpc.make("StopRun", { payload: byId }).pipe(writes()),
    Rpc.make("AnswerRun", {
      payload: { entry: Schema.String, answer: Answer },
      error: Failure,
    }).pipe(personal()),
    Rpc.make("ListActions", { success: Schema.Array(OfferedAction) }).pipe(
      reads("What agents and scripts may do through the plugins, and whether it asks."),
    ),
    Rpc.make("SetPermission", {
      payload: { actions: Schema.Array(Schema.String), permission: Permission },
      error: Failure,
    }).pipe(personal()),
    Rpc.make("ListToolRules", { success: ToolRules }).pipe(reads()),
    /** Puts rules in a list, out of the others; `null` forgets them. */
    Rpc.make("PlaceToolRules", {
      payload: { rules: Schema.Array(Schema.String), list: Schema.NullOr(Permission) },
      error: Failure,
    }).pipe(personal()),
    Rpc.make("ListEvents", {
      success: Schema.Struct({
        events: Schema.Array(ShownHappening),
        types: Schema.Array(EventType),
        custom: Schema.Array(
          Schema.Struct({
            name: Schema.String,
            file: Schema.String,
            version: Schema.String,
            ...CustomEvent.fields,
          }),
        ),
        problems: FileProblems,
      }),
    }).pipe(reads("What happened lately, every kind of event, and the custom ones.")),
    Rpc.make("SaveEvent", {
      payload: {
        name: Schema.String.check(Schema.isPattern(EVENT_NAME)),
        event: CustomEvent,
        was: WasVersion,
      },
      error: Failure,
    }).pipe(writes("Creates an event of the project, or replaces one.")),
    Rpc.make("RemoveEvent", { payload: { name: Schema.String }, error: Failure }).pipe(writes()),
    Rpc.make("EmitEvent", {
      payload: { name: Schema.String, data: Schema.Json },
      error: Failure,
    }).pipe(writes("Says that a custom event happens: the hooks that listen to it start.", EMIT)),
  ),
})
