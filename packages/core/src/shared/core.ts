import { Text } from "@daive/sdk/i18n"
import {
  definePlugin,
  Failure,
  personal,
  reads,
  SettingsSpec,
  SettingValue,
  WaitingAnswer,
  WaitingItem,
  writes,
} from "@daive/sdk/plugin"
import { HOME_HREF } from "@daive/sdk/work"
import { Schema } from "effect"
import { Rpc, RpcGroup } from "effect/rpc"
import {
  ClaudeSettingsChange,
  ClaudeSettingsDocument,
  ClaudeSettingsView,
} from "./claudeSettings.ts"
import { CoreMessages } from "./messages.ts"
import { Quotas } from "./quotas.ts"
import { TemplateMessages } from "./templateMessages.ts"

/** A plugin of `daive.config.ts`: it runs when it is on and has no problem. */
export const PluginStatus = Schema.Struct({
  id: Schema.String,
  kind: Schema.Literals(["plugin", "connector"]),
  name: Text,
  description: Text,
  /** Whether I want it in this project, on this computer. */
  on: Schema.Boolean,
  /** Why it does not run though it is on. */
  problem: Schema.NullOr(Text),
})
export type PluginStatus = typeof PluginStatus.Type

export const ListPlugins = Rpc.make("ListPlugins", {
  success: Schema.Struct({
    /** The name of the project they are for. */
    project: Schema.String,
    plugins: Schema.Array(PluginStatus),
    /** Why `daive.config.ts` could not be read; `null` when it was, or when there is none. */
    configProblem: Schema.NullOr(Text),
  }),
}).pipe(reads("The plugins of the project, and why one does not run."))

/** Starts or stops a plugin at once; the page then loads again, for its pages come and go. */
export const TurnPlugin = Rpc.make("TurnPlugin", {
  payload: { plugin: Schema.String, on: Schema.Boolean },
  error: Failure,
}).pipe(writes("Turns a plugin on or off in this project."))

/** What may be chosen for a plugin, what is, and what `daive.config.ts` fixes. */
export const PluginSettings = Schema.Struct({
  settings: SettingsSpec,
  values: Schema.Record(Schema.String, SettingValue),
  fixed: Schema.Array(Schema.String),
  /** The secrets that are set: what they are stays on the server side. */
  secrets: Schema.Array(Schema.String),
})
export type PluginSettings = typeof PluginSettings.Type

export const ReadSettings = Rpc.make("ReadSettings", {
  payload: { plugin: Schema.String },
  success: PluginSettings,
  error: Failure,
}).pipe(reads("What may be chosen for a plugin, and what is. Secrets are only named."))

export const SaveSettings = Rpc.make("SaveSettings", {
  payload: { plugin: Schema.String, values: Schema.Record(Schema.String, SettingValue) },
  error: Failure,
}).pipe(personal())

/** Keeps a secret out of the project, or forgets it with `null`. */
export const SaveSecret = Rpc.make("SaveSecret", {
  payload: {
    plugin: Schema.String,
    name: Schema.String,
    value: Schema.NullOr(Schema.RedactedFromValue(Schema.NonEmptyString)),
  },
  error: Failure,
}).pipe(personal())

/** Claude Code's own settings of this computer, without the secrets of their `env`. */
export const ReadClaudeSettings = Rpc.make("ReadClaudeSettings", {
  success: ClaudeSettingsView,
}).pipe(personal())

export const SaveClaudeSettings = Rpc.make("SaveClaudeSettings", {
  payload: {
    /** The document the change was made on, as it was read: `{}` when there was no file. */
    on: ClaudeSettingsDocument,
    change: ClaudeSettingsChange,
    /** The variables of `env` to set, or to remove with `null`, whose values stay on the server. */
    secrets: Schema.Record(Schema.String, Schema.NullOr(Schema.RedactedFromValue(Schema.String))),
  },
  error: Failure,
}).pipe(personal())

/** What waits for me, by plugin. */
export const ListWaiting = Rpc.make("ListWaiting", {
  success: Schema.Array(Schema.Struct({ plugin: Schema.String, items: Schema.Array(WaitingItem) })),
}).pipe(reads("What waits for the person, by plugin."))

/** Answers what waits for me where it is shown. Claude never does it in my name. */
export const AnswerWaiting = Rpc.make("AnswerWaiting", {
  payload: { plugin: Schema.String, id: Schema.String, answer: WaitingAnswer },
  error: Failure,
}).pipe(personal())

/** How much of my Claude plan is used, read at most once a minute. */
export const ReadQuotas = Rpc.make("ReadQuotas", { success: Quotas, error: Failure }).pipe(
  reads("How much of the Claude plan of the person is used."),
)

/** The id of each plugin that changed, as it does. */
export const WatchChanges = Rpc.make("WatchChanges", { success: Schema.String, stream: true }).pipe(
  personal(),
)

/** The template of plain data that Claude gives. */
export const DRAWING = "core.drawing"

const about = TemplateMessages.text

/** The core itself, declared as anyone else would. */
export const core = definePlugin("core", {
  name: CoreMessages.text("core"),
  description: CoreMessages.text("coreDescription"),
  settings: {
    theme: {
      kind: "choice",
      label: CoreMessages.text("theme"),
      help: CoreMessages.text("themeHint"),
      initial: "system",
      options: [
        { value: "system", label: CoreMessages.text("themeSystem") },
        { value: "light", label: CoreMessages.text("themeLight") },
        { value: "dark", label: CoreMessages.text("themeDark") },
      ],
    },
    home: {
      kind: "text",
      label: CoreMessages.text("homeView"),
      help: CoreMessages.text("homeViewHint"),
      initial: HOME_HREF,
    },
  },
  templates: {
    waiting: {
      ...{ name: about("waiting"), description: about("waitingHint"), icon: "inbox" },
      when: "To show all that waits for the person: questions, permissions, reviews.",
      ...{ least: { w: 4, h: 3 }, size: { w: 8, h: 5 } },
      atHome: {},
    },
    quota: {
      ...{ name: CoreMessages.text("quotas"), description: about("quotaHint"), icon: "gauge" },
      when: "To show how much of the Claude plan of the person is used.",
      ...{ least: { w: 3, h: 3 }, size: { w: 4, h: 5 } },
      atHome: {},
    },
    text: {
      ...{ name: about("text"), description: about("textHint"), icon: "file-text" },
      when: "To keep a text of the person in sight, in Markdown.",
      inputs: {
        title: { kind: "text", label: about("title"), initial: "" },
        text: {
          kind: "text",
          label: about("text"),
          help: about("inMarkdown"),
          initial: "",
          long: true,
        },
      },
      places: ["home", "space"],
      ...{ least: { w: 2, h: 2 }, size: { w: 4, h: 3 } },
    },
    links: {
      ...{ name: about("links"), description: about("linksHint"), icon: "link" },
      when: "To keep links of the person at hand.",
      inputs: {
        title: { kind: "text", label: about("title"), initial: "" },
        links: {
          kind: "list",
          label: about("links"),
          help: about("linksHelp"),
          pattern: "^(.*\\s)?(https?://|/)\\S+$",
          initial: [],
        },
      },
      places: ["home", "space"],
      ...{ least: { w: 2, h: 2 }, size: { w: 4, h: 3 } },
    },
    deadline: {
      ...{ name: about("deadline"), description: about("deadlineHint"), icon: "calendar-clock" },
      when: "To count down to a date.",
      inputs: {
        title: { kind: "text", label: about("title"), initial: "" },
        at: {
          kind: "text",
          label: about("deadlineAt"),
          help: about("deadlineAtHint"),
          pattern: "^(\\d{4}-\\d{2}-\\d{2}(T\\d{2}:\\d{2})?)?$",
          placeholder: "2026-12-31",
          initial: "",
        },
      },
      places: ["home", "space"],
      ...{ least: { w: 2, h: 2 }, size: { w: 3, h: 2 } },
    },
    drawing: {
      ...{ name: about("drawing"), description: about("drawingHint"), icon: "shapes" },
      when: "To draw plain data that no other template shows.",
      inputs: {
        title: { kind: "text", label: about("title"), initial: "" },
        content: { kind: "content", label: about("content") },
      },
      ...{ least: { w: 2, h: 2 }, size: { w: 6, h: 4 } },
    },
  },
  rpcs: RpcGroup.make(
    ListPlugins,
    TurnPlugin,
    ReadClaudeSettings,
    SaveClaudeSettings,
    ReadSettings,
    SaveSettings,
    SaveSecret,
    ListWaiting,
    AnswerWaiting,
    ReadQuotas,
    WatchChanges,
  ),
})
