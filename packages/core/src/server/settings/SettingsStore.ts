import {
  type AnyPlugin,
  accepts,
  Failure,
  type SettingsSpec,
  SettingValue,
  type ValuesOf,
} from "@daive/sdk/plugin"
import { type Document, Documents, Settings } from "@daive/sdk/server"
import { Context, Effect, Layer, Schema, Stream } from "effect"
import { ChangeHub } from "../ChangeHub.ts"

const Chosen = Schema.Record(Schema.String, SettingValue)
type Chosen = typeof Chosen.Type

/** The settings of one plugin: what may be chosen, what is, and what its config fixes. */
interface Section {
  readonly settings: SettingsSpec
  readonly fixed: Chosen
  readonly chosen: Document<Chosen>
}

/** What each setting holds: what the config fixes, else what was chosen, else what it starts at. */
const valuesOf = ({ settings, fixed }: Section, chosen: Chosen): Chosen =>
  Object.fromEntries(
    Object.entries(settings).map(([name, setting]) => [
      name,
      fixed[name] ?? (accepts(setting, chosen[name]) ? chosen[name] : setting.initial),
    ]),
  )

/** What the config fixes, or why it cannot. */
const fixedBy = Effect.fnUntraced(function* (
  { settings }: AnyPlugin,
  given: Readonly<Record<string, unknown>>,
) {
  const fixed: Record<string, SettingValue> = {}
  for (const [name, value] of Object.entries(given)) {
    const setting = settings[name]
    if (setting === undefined || !accepts(setting, value)) {
      return yield* Failure.of(`Its settings in daive.config.ts: "${name}" cannot be ${value}.`)
    }
    fixed[name] = value
  }
  return fixed
})

/** The settings of the core and of every plugin. */
export class SettingsStore extends Context.Service<
  SettingsStore,
  {
    /** Opens the settings of `plugin`, kept with its documents, and gives what it reads them with. */
    readonly open: (
      plugin: AnyPlugin,
      fixed: Readonly<Record<string, unknown>>,
    ) => Effect.Effect<Settings["Service"], Failure, Documents>
    readonly read: (plugin: string) => Effect.Effect<
      {
        readonly settings: SettingsSpec
        readonly values: Chosen
        readonly fixed: ReadonlyArray<string>
      },
      Failure
    >
    readonly save: (plugin: string, values: Chosen) => Effect.Effect<void, Failure>
  }
>()("@daive/core/SettingsStore") {
  static readonly layer = Layer.effect(
    SettingsStore,
    Effect.gen(function* () {
      const hub = yield* ChangeHub
      const sections = new Map<string, Section>()
      const sectionOf = (plugin: string) =>
        Effect.suspend(() => {
          const section = sections.get(plugin)
          return section === undefined
            ? Effect.fail(Failure.of(`"${plugin}" has no settings.`))
            : Effect.succeed(section)
        })

      return SettingsStore.of({
        open: Effect.fn("SettingsStore.open")(function* (plugin, given) {
          const documents = yield* Documents
          const section: Section = {
            settings: plugin.settings,
            fixed: yield* fixedBy(plugin, given),
            chosen: yield* documents.open("settings", Chosen, {}),
          }
          sections.set(plugin.id, section)
          return Settings.of({
            of: <S extends SettingsSpec>() => {
              // The plugin that asks is the one this was opened for: its spec is `S`.
              const values = (chosen: Chosen) => valuesOf(section, chosen) as ValuesOf<S>
              return {
                get: Effect.map(section.chosen.get, values),
                changes: Stream.map(section.chosen.changes, values),
              }
            },
          })
        }),
        read: Effect.fn("SettingsStore.read")(function* (plugin) {
          const section = yield* sectionOf(plugin)
          return {
            settings: section.settings,
            values: valuesOf(section, yield* section.chosen.get),
            fixed: Object.keys(section.fixed),
          }
        }),
        save: Effect.fn("SettingsStore.save")(function* (plugin, values) {
          const section = yield* sectionOf(plugin)
          for (const [name, value] of Object.entries(values)) {
            const setting = section.settings[name]
            if (setting === undefined || !accepts(setting, value)) {
              return yield* Failure.of(`"${name}" cannot be ${value}.`)
            }
            if (name in section.fixed) {
              return yield* Failure.of(`daive.config.ts fixes "${name}".`)
            }
          }
          yield* section.chosen.update((chosen) => ({ ...chosen, ...values }))
          yield* hub.publish("core")
          if (plugin !== "core") yield* hub.publish(plugin)
        }),
      })
    }),
  )
}
