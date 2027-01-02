import { Context, type Effect, type Schema, type Scope, type Stream } from "effect"
import type {
  AnsweredBy,
  Failure,
  SettingsSpec,
  ValuesOf,
  WaitingAnswer,
  WaitingItem,
} from "../plugin/index.ts"
import type { RunnableRef, Workspace } from "../work/index.ts"

/** Where a plugin runs. */
export class PluginContext extends Context.Service<
  PluginContext,
  {
    readonly id: string
    /** The folder `daive` was started from. */
    readonly projectFolder: string
  }
>()("@daive/sdk/PluginContext") {}

/** Says that what a plugin answers changed: every page that shows it asks again. */
export class Changes extends Context.Service<
  Changes,
  {
    readonly publish: Effect.Effect<void>
  }
>()("@daive/sdk/Changes") {}

/** A value kept in a file. Its updates run one after the other. */
export interface Document<A> {
  readonly get: Effect.Effect<A>
  /** The value now, then each one that replaces it. */
  readonly changes: Stream.Stream<A>
  /** Kept in the file first: when that fails, the value stays as it was. */
  readonly update: (change: (value: A) => A) => Effect.Effect<A, Failure>
}

/** What a plugin keeps on this machine for this project, one JSON file for each name. */
export class Documents extends Context.Service<
  Documents,
  {
    /** A file that `schema` no longer reads is set aside, never erased: `initial` replaces it. */
    readonly open: <A, I>(
      name: string,
      schema: Schema.Codec<A, I>,
      initial: A,
    ) => Effect.Effect<Document<A>, Failure>
  }
>()("@daive/sdk/Documents") {}

/**
 * Where secrets are: the keychain of this computer, unless Daive is started with another one. Each
 * entry is one text, `null` when there is none.
 */
export class Vault extends Context.Service<
  Vault,
  {
    readonly read: (entry: string) => Effect.Effect<string | null, Failure>
    /** Replaces the entry, or removes it with `null`. */
    readonly write: (entry: string, content: string | null) => Effect.Effect<void, Failure>
  }
>()("@daive/sdk/Vault") {}

/**
 * Documents only the person may read, in the vault and never in a file: what a service gave to act
 * for them. One that `schema` no longer reads is `initial` again, until something replaces it.
 */
export class Credentials extends Context.Service<Credentials, Documents["Service"]>()(
  "@daive/sdk/Credentials",
) {}

/** A file of the project, known by its name without its extension. */
export interface ProjectFile {
  readonly name: string
  /** From the project: `daive/agents/review.md`. */
  readonly file: string
  readonly content: string
  /** A mark of its content: it goes to the page, and comes back with what replaces it. */
  readonly version: string
}

/** The files of one kind in the project, which others write too: an editor, a pull. */
export interface FileFolder {
  /** In the order of their names. */
  readonly all: Effect.Effect<ReadonlyArray<ProjectFile>>
  readonly read: (name: string) => Effect.Effect<ProjectFile, Failure>
  /**
   * `was` is the version that was read, `null` for a new one: what someone else wrote
   * since then is never lost.
   */
  readonly write: (
    name: string,
    content: string,
    was: string | null,
  ) => Effect.Effect<void, Failure>
  readonly remove: (name: string) => Effect.Effect<void, Failure>
}

/** What a plugin keeps in the project, in git, for everyone who works on it. */
export class ProjectFiles extends Context.Service<
  ProjectFiles,
  {
    /**
     * The files of `daive/<folder>` that end with `extension`. Every page of the plugin asks again
     * when one of them changes, whoever changes it.
     */
    readonly open: (
      folder: string,
      extension: string,
    ) => Effect.Effect<FileFolder, never, Scope.Scope>
  }
>()("@daive/sdk/ProjectFiles") {}

/** Where Claude Code reads what is set up for it: skills, among others. */
export class ClaudeFolders extends Context.Service<
  ClaudeFolders,
  {
    /** What is mine, in every project: `~/.claude`, unless Daive is started with another one. */
    readonly mine: string
    /** The workspaces whose folder is there. What is set up in one is in its `.claude`. */
    readonly workspaces: Effect.Effect<ReadonlyArray<Pick<Workspace, "id" | "name" | "path">>>
  }
>()("@daive/sdk/ClaudeFolders") {}

/** What a person chose for a plugin, its initial value where they chose nothing. */
export class Settings extends Context.Service<
  Settings,
  {
    /** `plugin` is the one that asks: it reads its own. */
    readonly of: <S extends SettingsSpec>(plugin: {
      readonly settings: S
    }) => {
      readonly get: Effect.Effect<ValuesOf<S>>
      /** Those now, then each time one changes. */
      readonly changes: Stream.Stream<ValuesOf<S>>
    }
  }
>()("@daive/sdk/Settings") {}

/** Hears what is said to an item that asks, and who said it. */
export type HearAnswer = (
  id: string,
  answer: WaitingAnswer,
  by: AnsweredBy,
) => Effect.Effect<void, Failure>

/** What waits for me, on the home page and in the spaces it is of. */
export class Waiting extends Context.Service<
  Waiting,
  {
    /** Everything of this plugin that waits, the most pressing first: it replaces what it said. */
    readonly show: (
      items: ReadonlyArray<WaitingItem>,
      /** For those that have `asks`. */
      hear?: HearAnswer,
    ) => Effect.Effect<void>
  }
>()("@daive/sdk/Waiting") {}

/** A run that goes on by itself. */
export interface StartedRun {
  /** Its page, where it asks me what it asks. */
  readonly href: string
  /** What it gives at its end, or why it gives nothing. Not waiting any more does not stop it. */
  readonly outputs: Effect.Effect<Schema.Json, Failure>
}

/** Starts an agent or a script of any plugin, and hands over what it gives. */
export class Runner extends Context.Service<
  Runner,
  {
    /**
     * Starts one in no workspace, as if I did on its page: with my permissions, among the runs. Only
     * for a request someone makes: who makes it is who starts it, and Dave starts less than I do.
     */
    readonly start: (
      asked: RunnableRef & { readonly inputs: Readonly<Record<string, unknown>> },
    ) => Effect.Effect<StartedRun, Failure>
  }
>()("@daive/sdk/Runner") {}
