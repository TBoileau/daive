import { Text } from "@daive/sdk/i18n"
import { definePlugin, Failure } from "@daive/sdk/plugin"
import { Schema } from "effect"
import { Rpc, RpcGroup } from "effect/rpc"
import { AutomationsMessages } from "./automationsMessages.ts"
import { Permission } from "./permission.ts"
import { ToolRules } from "./toolRules.ts"

export const AutomationKind = Schema.Literals(["agent", "script"])
export type AutomationKind = typeof AutomationKind.Type

/** A file of the project that Daive runs: an agent, or a script. */
export const Automation = Schema.Struct({
  /** `agent:triage` */
  id: Schema.String,
  kind: AutomationKind,
  name: Schema.String,
  /** From the project: `daive/agents/triage.md`. */
  file: Schema.String,
  description: Schema.String,
  /** The event it starts on: `issues.created`. */
  on: Schema.NullOr(Schema.String),
  /** What it may do through the plugins: `issues.comment`. */
  actions: Schema.Array(Schema.String),
  /** What an agent may use of Claude Code, beyond reading the project: `Bash`. */
  tools: Schema.Array(Schema.String),
  model: Schema.NullOr(Schema.String),
  /** What its file holds: an agent's instructions, a script's code. */
  source: Schema.String,
  /** A mark of its file, and of those it imports: another one, and it is not what I turned on. */
  digest: Schema.String,
  /** Why it may not start by itself: it runs code whose changes Daive would not see. */
  neverAlone: Schema.NullOr(Text),
})
export type Automation = typeof Automation.Type

/**
 * Whether it starts on its event on this computer. `changed`: its file is not the one I turned on,
 * so it waits for me to look at it.
 */
export const Trigger = Schema.Literals(["none", "off", "on", "changed"])
export type Trigger = typeof Trigger.Type

export const ListedAutomation = Schema.Struct({ ...Automation.fields, trigger: Trigger })
export type ListedAutomation = typeof ListedAutomation.Type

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
})
export type Happening = typeof Happening.Type

/** One as its page lists it: what it is about is for who starts on it. */
const { data: _, ...shown } = Happening.fields
const ShownHappening = Schema.Struct(shown)

export const Run = Schema.Struct({
  id: Schema.String,
  automation: Schema.String,
  kind: AutomationKind,
  name: Schema.String,
  /** What started it; `null` when I did. */
  event: Schema.NullOr(Happening),
  startedAt: Schema.Number,
  endedAt: Schema.NullOr(Schema.Number),
  status: Schema.Literals(["running", "done", "failed", "stopped"]),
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
  id: Schema.String,
  automation: Schema.String,
  kind: AutomationKind,
  name: Schema.String,
  /** The title of what started it; `null` when I did. */
  event: Schema.NullOr(Schema.String),
  startedAt: Schema.Number,
  status: Run.fields.status,
  /** Something waits for my yes. */
  waits: Schema.Boolean,
})
export type RunSummary = typeof RunSummary.Type

/** `always`: this time and the next ones. `auto`: this time, and Claude Code judges the rest. */
export const Answer = Schema.Literals(["yes", "always", "auto", "no"])
export type Answer = typeof Answer.Type

export const runHref = (id: string) => `/automations/runs/${id}`

/** What of a run waits for my yes. */
export const waitingIn = ({ entries }: Run): ReadonlyArray<ActionEntry> =>
  entries.filter(
    (entry): entry is ActionEntry => entry.kind === "action" && entry.outcome === "waiting",
  )

const byId = { id: Schema.String }
const words = AutomationsMessages.text

/** Scripts, agents, and what they do: part of the core, built as any plugin. */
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
      options: [
        { value: "default", label: words("modelDefault") },
        { value: "opus", label: { literal: "Opus" } },
        { value: "sonnet", label: { literal: "Sonnet" } },
        { value: "haiku", label: { literal: "Haiku" } },
      ],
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
  rpcs: RpcGroup.make(
    Rpc.make("ListAutomations", {
      success: Schema.Struct({
        automations: Schema.Array(ListedAutomation),
        /** The files that cannot be read, and why. */
        problems: Schema.Array(Schema.Struct({ file: Schema.String, problem: Text })),
      }),
    }),
    Rpc.make("StartAutomation", { payload: byId, success: Schema.String, error: Failure }),
    Rpc.make("TurnOn", {
      /** The digest I saw: a file that changed since then is not turned on. */
      payload: { ...byId, digest: Schema.String },
      error: Failure,
    }),
    Rpc.make("TurnOff", { payload: byId, error: Failure }),
    Rpc.make("ListRuns", { success: Schema.Array(RunSummary) }),
    Rpc.make("ReadRun", { payload: byId, success: Run, error: Failure }),
    Rpc.make("StopRun", { payload: byId }),
    Rpc.make("AnswerRun", {
      payload: { entry: Schema.String, answer: Answer },
      error: Failure,
    }),
    Rpc.make("ListActions", { success: Schema.Array(OfferedAction) }),
    Rpc.make("SetPermission", {
      payload: { actions: Schema.Array(Schema.String), permission: Permission },
      error: Failure,
    }),
    Rpc.make("ListToolRules", { success: ToolRules }),
    /** Puts rules in a list, out of the others; `null` forgets them. */
    Rpc.make("PlaceToolRules", {
      payload: { rules: Schema.Array(Schema.String), list: Schema.NullOr(Permission) },
      error: Failure,
    }),
    Rpc.make("ListEvents", {
      success: Schema.Struct({
        events: Schema.Array(ShownHappening),
        types: Schema.Array(Schema.Struct({ type: Schema.String, title: Text })),
      }),
    }),
  ),
})
