import type { Text } from "@daive/ui/i18n"
import { Schema } from "effect"
import { type Rpc, RpcGroup } from "effect/rpc"
import type { ServerPlugin } from "../server/defineServerPlugin.ts"
import { type EventKind, type EventKinds, eventKindOf } from "./events.ts"
import type { FixableOf, SettingsSpec } from "./settings.ts"
import { TEMPLATE_NAME, type TemplateSpecs } from "./template.ts"

/** A connector feeds the others from a service outside; a plugin brings a notion and its pages. */
export type PluginKind = "plugin" | "connector"

/**
 * What a plugin is, for its server side and its web side alike: it holds data and schemas, no code
 * that runs on one side only.
 */
export interface Plugin<
  Id extends string = string,
  Options extends Schema.Top = Schema.Top,
  Rpcs extends Rpc.Any = Rpc.Any,
  Settings extends SettingsSpec = SettingsSpec,
  Events extends EventKinds = EventKinds,
  Templates extends TemplateSpecs = TemplateSpecs,
> {
  /** In its addresses, its files and its requests: `issues`. */
  readonly id: Id
  readonly kind: PluginKind
  readonly name: Text
  readonly description: Text
  /** What `daive.config.ts` may say to it. */
  readonly options: Options
  /** What a person may choose, on its page. */
  readonly settings: Settings
  /** What happens in it, that scripts and agents may start on: `created` is `issues.created`. */
  readonly events: { readonly [Name in keyof Events]: EventKind }
  /** The pieces of interface it brings; its web side has the code of each, by the same name. */
  readonly templates: Templates
  /** What its web side asks its server side. */
  readonly rpcs: RpcGroup.RpcGroup<Rpcs>
}

/** Any plugin, where only its words and its id matter. */
export type AnyPlugin = Pick<
  Plugin,
  "id" | "kind" | "name" | "description" | "settings" | "events" | "templates"
>

/** Where the server side of a plugin answers: `/api/rpc/issues`. */
export const RPC_PATH = "/api/rpc"

const ID = /^[a-z][a-z0-9-]*$/

/** Declares a plugin. Without `options`, its config says nothing; without `rpcs`, it answers nothing. */
export const definePlugin = <
  const Id extends string,
  Options extends Schema.Top = Schema.Struct<Record<never, never>>,
  Rpcs extends Rpc.Any = never,
  const Settings extends SettingsSpec = Record<never, never>,
  const Events extends EventKinds = Record<never, never>,
  const Templates extends TemplateSpecs = Record<never, never>,
>(
  id: Id,
  given: {
    readonly name: Text
    readonly description: Text
    readonly options?: Options
    readonly settings?: Settings
    readonly events?: Events
    readonly templates?: Templates
    readonly rpcs?: RpcGroup.RpcGroup<Rpcs>
  },
): Plugin<Id, Options, Rpcs, Settings, Events, Templates> => {
  if (!ID.test(id)) throw new Error(`"${id}" is not a plugin id: lowercase letters, digits, "-"`)
  const wrong = Object.keys(given.templates ?? {}).find((name) => !TEMPLATE_NAME.test(name))
  if (wrong !== undefined) throw new Error(`"${wrong}" is not the name of a template: letters`)
  return {
    id,
    kind: "plugin",
    name: given.name,
    description: given.description,
    // The defaults of the type parameters, which are what they are when nothing is given.
    options: given.options ?? (Schema.Struct({}) as Schema.Top as Options),
    settings: given.settings ?? ({} as Settings),
    events: Object.fromEntries(
      Object.entries(given.events ?? {}).map(([name, kind]) => [name, eventKindOf(kind)]),
    ) as { readonly [Name in keyof Events]: EventKind },
    templates: given.templates ?? ({} as Templates),
    rpcs: given.rpcs ?? (RpcGroup.make() as RpcGroup.Any as RpcGroup.RpcGroup<Rpcs>),
  }
}

/** Declares a connector, which is otherwise a plugin like any other. */
export const defineConnector: typeof definePlugin = (id, given) => ({
  ...definePlugin(id, given),
  kind: "connector",
})

/** A plugin as `daive.config.ts` lists it: what it is, what it was told, where its two sides are. */
export interface PluginEntry {
  readonly plugin: AnyPlugin
  readonly options: unknown
  /** The settings it fixes: nobody changes them on the page. */
  readonly fixed: Readonly<Record<string, unknown>>
  readonly server?: (() => Promise<{ readonly default: ServerPlugin }>) | undefined
  /** The module of its web side, as a `file:` address. */
  readonly web?: URL | undefined
}

/** The options of a plugin, and `settings` for those the project fixes for everyone. */
type Given<Options extends Schema.Top, Settings extends SettingsSpec> = Options["Encoded"] & {
  readonly settings?: FixableOf<Settings>
}

type GivenArgs<Options extends Schema.Top, Settings extends SettingsSpec> =
  Record<never, never> extends Options["Encoded"]
    ? [given?: Given<Options, Settings>]
    : [given: Given<Options, Settings>]

/**
 * What a plugin's package exports by default: called in `daive.config.ts` with the options of the
 * plugin. Each side is loaded by whoever runs it, and only then.
 */
export const configurable =
  <Options extends Schema.Top, Settings extends SettingsSpec>(
    plugin: AnyPlugin & { readonly options: Options; readonly settings: Settings },
    sides: Pick<PluginEntry, "server" | "web">,
  ) =>
  (...args: GivenArgs<Options, Settings>): PluginEntry => {
    const { settings = {}, ...options } = (args[0] ?? {}) as Given<Options, Settings>
    return { plugin, options, fixed: settings, ...sides }
  }
