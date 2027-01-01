import { Context, type Effect, type Schema, type Scope } from "effect"
import type { Text } from "../i18n/index.ts"
import type { EventKinds, Failure } from "../plugin/index.ts"
import type { ItemRef } from "../work/index.ts"

interface Declared<Input> {
  /** In the plugin: `comment` is `issues.comment`. */
  readonly name: string
  /** For the person: "Comment on an issue". */
  readonly title: Text
  /** For who writes a script, and for Claude: what it does and what it gives back. */
  readonly help: string
  readonly input: Schema.Codec<Input, unknown>
  /** What it gives is sent as JSON. */
  readonly run: (input: Input) => Effect.Effect<unknown, Failure>
}

/** Gives what the plugin knows, and changes nothing. */
interface ReadAction<Input> extends Declared<Input> {
  readonly effect: "read"
}
/** Changes something: a person is asked first, unless they said otherwise. */
interface WriteAction<Input> extends Declared<Input> {
  readonly effect: "write"
  /** What this input would change and where, for the person who is asked. */
  readonly about: (input: Input) => Effect.Effect<Text, Failure>
}
/** Something scripts and agents may do. */
export type Action<Input> = ReadAction<Input> | WriteAction<Input>

/** What a plugin lets scripts and agents do. Its own pages do not go through it. */
export class Actions extends Context.Service<
  Actions,
  {
    /** Offers `action` for as long as the plugin runs. */
    readonly provide: <Input>(action: Action<Input>) => Effect.Effect<void, never, Scope.Scope>
  }
>()("@daive/sdk/Actions") {}

/** Something that happened, as a script or an agent that starts on it is told. */
export interface Happened {
  /** What it happened to, for the person: "SHOP-101 The cart loses its discount". */
  readonly title: string
  /** Its page. */
  readonly href: string
  readonly data: Schema.Json
  /** What it happened to, when a store holds it: what starts on it finds its workspace. */
  readonly item?: ItemRef
}

/** What happens in a plugin: it declares each kind in `events`. */
export class Events extends Context.Service<
  Events,
  {
    /** `plugin` is the one that tells: it says its own. */
    readonly of: <const E extends EventKinds>(plugin: {
      readonly events: E
    }) => {
      readonly emit: (event: keyof E & string, happened: Happened) => Effect.Effect<void>
    }
  }
>()("@daive/sdk/Events") {}
