import { Schema } from "effect"
import { Rpc, RpcGroup } from "effect/rpc"
import { Text } from "../i18n/index.ts"
import {
  Failure,
  personal,
  reads,
  TemplateInfo,
  TemplateValues,
  WasVersion,
  writes,
} from "../plugin/index.ts"
import { SchemaFields } from "../schema/index.ts"
import { ActionSaid, Gathered, GivenBySpace, ItemRead } from "./gather.ts"
import { ItemRef } from "./itemRef.ts"
import { RunPlace } from "./place.ts"
import { Reference, ReferenceKindInfo } from "./reference.ts"
import { Runnable, RunnableKindInfo, RunnableRef, WorkState } from "./runnable.ts"
import { StoreInfo, StoreItem, View } from "./store.ts"
import { RuleKindInfo, Workspace, WorkspaceRule } from "./workspace.ts"

/** My home page, wherever Daive opens. */
export const HOME_HREF = "/home"

const cells = Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 10_000 }))
/** Where a template is on the home page, in the cells of a grid of twelve columns. */
export const HomeCell = Schema.Struct({ x: cells, y: cells, w: cells, h: cells })
export type HomeCell = typeof HomeCell.Type

/** What starts: something of a plugin, or a conversation with Claude. */
export const LaunchTarget = Schema.Union([
  Schema.Struct({
    type: Schema.Literal("runnable"),
    kind: Schema.String,
    id: Schema.String,
    inputs: Schema.Record(Schema.String, Schema.Json),
  }),
  Schema.Struct({
    type: Schema.Literal("session"),
    /** What it is asked first; it waits for me without one. */
    prompt: Schema.NullOr(Schema.String),
  }),
])
export type LaunchTarget = typeof LaunchTarget.Type

/** Where something would run, before it is asked to. */
export const LaunchPlan = Schema.Struct({
  /** `null`: no rule finds one. */
  workspace: Schema.NullOr(Schema.String),
  /** The rule that found it. */
  because: Schema.NullOr(Text),
  place: RunPlace,
  /** The branch of the item, when it has one in this workspace. */
  branch: Schema.NullOr(Schema.String),
  /** The rule to offer to keep; `null` when one already finds it, or when nothing tells. */
  suggested: Schema.NullOr(WorkspaceRule),
})
export type LaunchPlan = typeof LaunchPlan.Type

/** Something that was started: a run, or a session with Claude. */
export const WorkEntry = Schema.Struct({
  href: Schema.String,
  title: Schema.String,
  state: WorkState,
  at: Schema.Number,
  /** On what. */
  item: Schema.NullOr(Schema.Struct({ ...ItemRef.fields, title: Schema.String })),
  branch: Schema.NullOr(Schema.String),
})
export type WorkEntry = typeof WorkEntry.Type

/** Whether it may still do something: it runs, it sleeps or it waits for me. */
export const goesOn = ({ state }: Pick<WorkEntry, "state">) =>
  state !== "done" && state !== "failed" && state !== "stopped"

/** What something that runs may be given: what the plugins do, and what Claude Code has. */
export const Abilities = Schema.Struct({
  actions: Schema.Array(
    Schema.Struct({
      /** `issues.comment` */
      id: Schema.String,
      title: Text,
      help: Schema.String,
      effect: Schema.Literals(["read", "write"]),
      /** A JSON Schema. */
      input: Schema.Json,
      /** The plugin that offers it. */
      plugin: Text,
    }),
  ),
  /** The tools of Claude Code it does not have without being given them. */
  tools: Schema.Array(Schema.Struct({ name: Schema.String, title: Text, group: Text })),
  models: Schema.Array(Schema.Struct({ value: Schema.String, label: Schema.String })),
})
export type Abilities = typeof Abilities.Type

/** What the pages of every plugin ask the core: it answers them with its own. */
export const workRpcs = RpcGroup.make(
  Rpc.make("ListStores", { success: Schema.Array(StoreInfo) }).pipe(
    reads("The stores, such as issues and pull requests, and the fields they are filtered by."),
  ),
  Rpc.make("ListViews", { success: Schema.Array(View) }).pipe(
    reads("The views of every store: a store with conditions."),
  ),
  Rpc.make("ListItems", {
    payload: {
      store: Schema.String,
      /** Those of this view only. */
      view: Schema.optionalKey(Schema.String),
      conditions: View.fields.conditions,
      most: Schema.Number,
    },
    success: Schema.Struct({ items: Schema.Array(StoreItem), total: Schema.Number }),
    error: Failure,
  }).pipe(reads("The items of a store, or of one of its views, of which every condition is true.")),
  Rpc.make("GatherItems", {
    payload: { reads: Schema.Array(ItemRead) },
    success: Gathered,
    error: Failure,
  }).pipe(
    reads(
      "Items of several stores at once, and those tied to others: the pull requests of the issues of a milestone.",
    ),
  ),
  Rpc.make("ListGiven", { success: Schema.Array(GivenBySpace) }).pipe(
    reads("What each space gives by itself to the templates it shows."),
  ),
  /** What a button of a page is about to do, for the person who clicked it. */
  Rpc.make("SayAction", {
    payload: { id: Schema.String, input: Schema.Json },
    success: ActionSaid,
    error: Failure,
  }).pipe(personal()),
  Rpc.make("DoAction", {
    payload: { id: Schema.String, input: Schema.Json },
    /** `started`: it is a run, which goes on by itself. */
    success: Schema.Struct({ started: Schema.Boolean }),
    error: Failure,
  }).pipe(personal()),
  Rpc.make("ListTemplates", { success: Schema.Array(TemplateInfo) }).pipe(
    reads(
      "The templates: the pieces of interface that can be shown in a page, a session or the home page, when each is the one to show, and the inputs it takes. An input of the kind `reference` is given the id of what is cited by its `of`, one of the kind `view` the id of a view.",
    ),
  ),
  /** What is placed is checked first: then it is known to show something. */
  Rpc.make("CheckTemplate", {
    payload: { template: Schema.String, inputs: TemplateValues },
    /** All its inputs, each by the id that does not change. */
    success: TemplateValues,
    error: Failure,
  }).pipe(reads("Says whether a template can be shown with these inputs, and why not.")),
  Rpc.make("PlaceOnHome", {
    payload: {
      template: Schema.String,
      inputs: TemplateValues,
      /** In the first hole that takes it without. */
      at: Schema.optionalKey(HomeCell),
    },
    success: Schema.String,
    error: Failure,
  }).pipe(
    writes(
      "Adds a template to the home page, where there is room unless `at` says where, in a grid of 12 columns. Gives its id there.",
    ),
  ),
  Rpc.make("SaveView", {
    payload: {
      /** `null` for a new one. */
      id: Schema.NullOr(Schema.String),
      was: WasVersion,
      store: Schema.String,
      name: Schema.NonEmptyString,
      conditions: View.fields.conditions,
    },
    success: Schema.String,
    error: Failure,
  }).pipe(writes("Creates a view of a store, or replaces one. Gives its id.")),
  Rpc.make("RemoveView", { payload: { id: Schema.String }, error: Failure }).pipe(writes()),
  Rpc.make("ListWorkspaces", {
    success: Schema.Struct({
      workspaces: Schema.Array(Workspace),
      ruleKinds: Schema.Array(RuleKindInfo),
    }),
  }).pipe(reads("The folders work is done in, and the rules that say what belongs to each.")),
  Rpc.make("ListRunnables", {
    success: Schema.Struct({
      kinds: Schema.Array(RunnableKindInfo),
      runnables: Schema.Array(Schema.Struct({ ...Runnable.fields, kind: Schema.String })),
    }),
  }).pipe(reads("The agents, scripts and whatever else can be launched, with their inputs.")),
  Rpc.make("ListAbilities", { success: Abilities }).pipe(
    reads("What an agent or a script may be given: actions of plugins, tools, models."),
  ),
  Rpc.make("ListSchemas", { success: Schema.Record(Schema.String, SchemaFields) }).pipe(
    reads("The schemas of the project, by name."),
  ),
  Rpc.make("ListReferenceKinds", { success: Schema.Array(ReferenceKindInfo) }).pipe(
    reads("The kinds of things a message may point at, such as @issue/ and @agent/."),
  ),
  Rpc.make("SearchReferences", {
    payload: {
      prefix: Schema.String,
      /** What is typed after it; all of them without. */
      typed: Schema.String,
    },
    success: Schema.Array(Reference),
    error: Failure,
  }).pipe(reads("The things of a kind whose name has what is typed, the first ones only.")),
  Rpc.make("ReadReference", {
    payload: { prefix: Schema.String, id: Schema.String },
    success: Schema.String,
    error: Failure,
  }).pipe(reads("All there is to know of what @prefix/id points at.")),
  Rpc.make("PlanLaunch", {
    payload: {
      item: Schema.NullOr(ItemRef),
      /** The one I picked; the rules are asked without one. */
      workspace: Schema.NullOr(Schema.String),
    },
    success: LaunchPlan,
    error: Failure,
  }).pipe(reads("The workspace something on this item would run in, and where in it.")),
  Rpc.make("Launch", {
    payload: {
      target: LaunchTarget,
      item: Schema.NullOr(ItemRef),
      workspace: Schema.NullOr(Schema.String),
      place: RunPlace,
      /** Kept in the workspace first. */
      rule: Schema.NullOr(WorkspaceRule),
    },
    /** The page of what started. */
    success: Schema.String,
    error: Failure,
  }).pipe(writes("Starts an agent, a script or a session. Gives the address of its page.")),
  Rpc.make("ListWork", {
    payload: { item: Schema.NullOr(ItemRef), runnable: Schema.NullOr(RunnableRef) },
    success: Schema.Array(WorkEntry),
  }).pipe(reads("What ran on an item, or what an agent or a script did, the last first.")),
)

/** The part of the core that answers `workRpcs`. */
export const WORK = "work"
/** What the runs say they changed under: on their own, for they change at each step. */
export const RUNS = "automations.runs"

/** Those whose runs and sessions `ListWork` gives: it is asked again when they change. */
export const WORKERS = [RUNS, "sessions"]
