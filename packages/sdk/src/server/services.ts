import { Context, type Effect, type Schema, type Stream } from "effect"
import type { Failure } from "../plugin/index.ts"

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
