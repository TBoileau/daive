import { Effect, type Schema, type Scope } from "effect"
import { literal } from "../i18n/index.ts"
import { Failure, type FileProblems, type SettingsSpec, type ValuesOf } from "../plugin/index.ts"
import type { SchemaFields } from "../schema/index.ts"
import {
  type ItemCheckout,
  infoOf,
  itemOf,
  type RuleKindInfo,
  type Runnable,
  type RunnableKindInfo,
  type Store,
  type StoreInfo,
  type StoreItem,
  type View,
  viewsOf,
  type Workspace,
} from "../work/index.ts"
import type { Happened } from "./automation.ts"
import { Contracts, defineContract } from "./Contracts.ts"
import { foundIn, serveReferences, tellRunnable } from "./references.ts"

/** An item with what is needed to work on it. */
export interface WorkItem extends StoreItem {
  readonly store: string
  readonly checkout: ItemCheckout
}

/** A store, for what does not know its items. */
export interface ServedStore {
  readonly id: string
  readonly info: Effect.Effect<StoreInfo>
  readonly views: ReadonlyArray<View>
  readonly items: Effect.Effect<ReadonlyArray<StoreItem>>
  readonly find: (id: string) => Effect.Effect<WorkItem, Failure>
  /** All there is to know of an item, for Claude: its description, its comments. */
  readonly tell: (id: string) => Effect.Effect<string, Failure>
}

/** The stores of the plugins that run. */
export const storeContract = defineContract<ServedStore>()("work.store")

const NO_CHECKOUT: ItemCheckout = { remote: null, branch: null }

/** Opens a store to the rest of Daive, for as long as the plugin runs. */
export const serveStore = <Item>(
  store: Store<Item>,
  given: {
    readonly items: Effect.Effect<ReadonlyArray<Item>>
    readonly tell: (item: Item) => Effect.Effect<string, Failure>
    /** Where its code is, for a store of things that have some. */
    readonly checkout?: (item: Item) => ItemCheckout
  },
): Effect.Effect<void, never, Contracts | Scope.Scope> => {
  const find = (id: string) =>
    Effect.flatMap(given.items, (items) => {
      const found = items.find((item) => store.item(item).id === id)
      return found === undefined
        ? Effect.fail(Failure.of(`Nothing here is called "${id}".`))
        : Effect.succeed(found)
    })
  const served = Contracts.use((contracts) =>
    contracts.provide(storeContract, {
      id: store.id,
      info: Effect.map(given.items, (items) => infoOf(store, items)),
      views: viewsOf(store),
      items: Effect.map(given.items, (items) => items.map((item) => itemOf(store, item))),
      find: (id) =>
        Effect.map(find(id), (item) => ({
          ...itemOf(store, item),
          store: store.id,
          checkout: given.checkout?.(item) ?? NO_CHECKOUT,
        })),
      tell: (id) => Effect.flatMap(find(id), given.tell),
    }),
  )
  const { id, one: name, prefix, icon } = store
  const [plugin = ""] = id.split(".")
  if (prefix === null) return served
  const cited = Effect.map(given.items, (items) => citedBy(items.map((item) => store.item(item))))
  /** By its own id too: what was written when two were said the same is still right. */
  const idOf = (id: string) =>
    Effect.map(cited, (all) => all.find((one) => one.id === id)?.item.id ?? id)
  const cite = (id: string) =>
    idOf(id).pipe(
      Effect.flatMap(find),
      Effect.map((item) => store.item(item).id),
    )
  return Effect.andThen(
    served,
    serveReferences({
      ...{ prefix, name, icon, plugin, idOf: cite },
      all: Effect.map(cited, (all) =>
        all.map(({ id, item: { id: whole, title, href } }) => ({
          ...{ id, whole, title, href, detail: null, state: null, icon: null, tint: null },
        })),
      ),
      read: (id) => idOf(id).pipe(Effect.flatMap(find), Effect.flatMap(given.tell)),
      item: (id) => Effect.map(cite(id), (id) => ({ store: store.id, id })),
    }),
  )
}

/** Each by what people say it by, unless two are said the same: `acme/api#12` of two services. */
const citedBy = <Item extends Pick<StoreItem, "id" | "key">>(items: ReadonlyArray<Item>) => {
  const counts = new Map<string, number>()
  for (const { key } of items) {
    if (key !== undefined) counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return items.map((item) => ({
    id: item.key !== undefined && counts.get(item.key) === 1 ? item.key : item.id,
    item,
  }))
}

/** A kind of rule: what its form asks is declared, what it does with it is free. */
export interface RuleKind<Form extends SettingsSpec = SettingsSpec>
  extends Omit<RuleKindInfo, "form"> {
  readonly form: Form
  readonly matches: (
    item: WorkItem,
    values: ValuesOf<Form>,
    workspace: Workspace,
  ) => Effect.Effect<boolean, Failure>
  /** What its form holds when it is offered for an item; `null` when it does not suit. */
  readonly suggest: (item: WorkItem, workspace: Workspace) => ValuesOf<Form> | null
}

/** The kinds of rule of the plugins that run. */
export const ruleKindContract = defineContract<RuleKind>()("work.rule")

/** Brings a kind of rule, for as long as the plugin runs. */
export const serveRuleKind = <const Form extends SettingsSpec>(kind: RuleKind<Form>) =>
  // The values it is given are read with its own form first.
  Contracts.use((contracts) => contracts.provide(ruleKindContract, kind as unknown as RuleKind))

/** What Claude is asked to do in a run. */
export interface ClaudeJob {
  readonly instructions: string
  /** `null`: the one chosen in the settings. */
  readonly model: string | null
  /** Tools of Claude Code it may use beyond reading: `Bash`. */
  readonly tools: ReadonlyArray<string>
  /** What it must give at its end; nothing without fields. */
  readonly outputs: SchemaFields
}

/** What something that runs is given. All it does goes through it, with my permissions. */
export interface RunContext {
  /** The mark of what was let run: when its files have another one since, it must not. */
  readonly digest: string
  /** Where it works. */
  readonly folder: string
  readonly workspace: Workspace | null
  readonly item: WorkItem | null
  /** What started it; `null` when I did. */
  readonly event: RunEvent | null
  /** What its fields describe: they were read before it starts. */
  readonly inputs: Readonly<Record<string, Schema.Json>>
  /** Those of the project, by name. */
  readonly variables: Readonly<Record<string, Schema.Json>>
  /** Does one of the actions it declares, once I allow it. */
  readonly act: (action: string, input: unknown) => Effect.Effect<unknown, Failure>
  /** Writes a line in the run. */
  readonly say: (...texts: ReadonlyArray<string>) => Effect.Effect<void>
  /** Runs Claude Code to its end, and gives what it was asked for. */
  readonly claude: (job: ClaudeJob) => Effect.Effect<unknown, Failure>
}

/** What happened, as what starts on it is told. */
export interface RunEvent extends Happened {
  /** `issues.created` */
  readonly type: string
  readonly at: number
}

/** A kind of thing people launch: its plugin says what there is, and how one runs. */
export interface RunnableKind extends RunnableKindInfo {
  readonly list: Effect.Effect<{
    readonly runnables: ReadonlyArray<Runnable>
    /** The files that cannot be read, and why. */
    readonly problems: FileProblems
  }>
  /** Runs one to its end, and gives what its `outputs` describe. It stops with the effect. */
  readonly run: (id: string, context: RunContext) => Effect.Effect<unknown, Failure>
}

/** The kinds of the plugins that run. */
export const runnableContract = defineContract<RunnableKind>()("work.runnable")

/** Lets people launch what a plugin has, for as long as it runs. */
export const serveRunnables = (kind: RunnableKind) =>
  Effect.andThen(
    Contracts.use((contracts) => contracts.provide(runnableContract, kind)),
    serveReferences({
      ...{ prefix: kind.id, name: kind.name, icon: kind.icon },
      all: Effect.map(kind.list, ({ runnables }) =>
        runnables.map(({ id, name, description, icon, tint, href }) => ({
          ...{ id, title: name, icon, tint, href, state: null },
          detail: description === "" ? null : literal(description),
        })),
      ),
      read: (id, schemas) =>
        kind.list.pipe(
          Effect.flatMap(({ runnables }) => foundIn(runnables, id)),
          Effect.map((one) => tellRunnable(kind, one, schemas)),
        ),
    }),
  )
