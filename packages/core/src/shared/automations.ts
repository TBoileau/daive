import { Text } from "@daive/sdk/i18n"
import { definePlugin, Failure } from "@daive/sdk/plugin"
import { Schema } from "effect"
import { Rpc, RpcGroup } from "effect/rpc"
import { AutomationsMessages } from "./automationsMessages.ts"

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

export const Permission = Schema.Literals(["allow", "ask", "deny"])
export type Permission = typeof Permission.Type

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
      payload: { action: Schema.String, permission: Permission },
      error: Failure,
    }),
    /** The uses of the tools of Claude Code I always allow: `Bash(git status:*)`. */
    Rpc.make("ListToolRules", { success: Schema.Array(Schema.String) }),
    Rpc.make("ForgetToolRule", { payload: { rule: Schema.String }, error: Failure }),
    Rpc.make("ListEvents", {
      success: Schema.Struct({
        events: Schema.Array(ShownHappening),
        types: Schema.Array(Schema.Struct({ type: Schema.String, title: Text })),
      }),
    }),
  ),
})
