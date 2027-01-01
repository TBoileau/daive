import {
  type AnyPlugin,
  accepts,
  Failure,
  type Setting,
  type SettingsSpec,
  SettingValue,
  type ValuesOf,
} from "@daive/sdk/plugin"
import { Credentials, type Document, Documents, Settings } from "@daive/sdk/server"
import { Context, Effect, Layer, type Redacted, Schema, Stream } from "effect"
import { ChangeHub } from "../ChangeHub.ts"

const Chosen = Schema.Record(Schema.String, SettingValue)
type Chosen = typeof Chosen.Type

const Secrets = Schema.Record(Schema.String, Schema.RedactedFromValue(Schema.String))
type Secrets = typeof Secrets.Type

/** For a plugin that has none: the vault is not opened for it. */
const NO_SECRETS: Document<Secrets> = {
  get: Effect.succeed({}),
  changes: Stream.concat(Stream.make({}), Stream.never),
  update: () => Effect.succeed({}),
}

/** The settings of one plugin: what may be chosen, what is, and what its config fixes. */
interface Section {
  readonly settings: SettingsSpec
  readonly fixed: Chosen
  readonly chosen: Document<Chosen>
  /** In the vault. */
  readonly secrets: Document<Secrets>
}

const secretsOf = (settings: SettingsSpec) =>
  Object.keys(settings).filter((name) => settings[name]?.kind === "secret")

/**
 * What each setting holds: what the config fixes, else what was chosen, else what it starts at.
 * Secrets are not there.
 */
const valuesOf = ({ settings, fixed }: Section, chosen: Chosen): Chosen =>
  Object.fromEntries(
    Object.entries(settings).flatMap(([name, setting]) =>
      setting.kind === "secret"
        ? []
        : [
            [
              name,
              fixed[name] ?? (accepts(setting, chosen[name]) ? chosen[name] : setting.initial),
            ],
          ],
    ),
  )

/** Why `setting` cannot hold `value`, which is not repeated when it is a secret. */
const refusal = (name: string, setting: Setting | undefined, value: unknown) =>
  setting?.kind === "secret"
    ? `"${name}" is a secret: set it in Settings.`
    : `"${name}" cannot be ${value}.`

/** What the config fixes, or why it cannot. */
const fixedBy = Effect.fnUntraced(function* (
  { settings }: AnyPlugin,
  given: Readonly<Record<string, unknown>>,
) {
  const fixed: Record<string, SettingValue> = {}
  for (const [name, value] of Object.entries(given)) {
    const setting = settings[name]
    if (setting === undefined || !accepts(setting, value)) {
      return yield* Failure.of(`Its settings in daive.config.ts: ${refusal(name, setting, value)}`)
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
    ) => Effect.Effect<Settings["Service"], Failure, Documents | Credentials>
    readonly read: (plugin: string) => Effect.Effect<
      {
        readonly settings: SettingsSpec
        readonly values: Chosen
        readonly fixed: ReadonlyArray<string>
        /** The secrets that are set. */
        readonly secrets: ReadonlyArray<string>
      },
      Failure
    >
    readonly save: (plugin: string, values: Chosen) => Effect.Effect<void, Failure>
    /** Keeps a secret, or forgets it with `null`. */
    readonly saveSecret: (
      plugin: string,
      name: string,
      value: Redacted.Redacted<string> | null,
    ) => Effect.Effect<void, Failure>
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

      const tell = (plugin: string) =>
        hub
          .publish("core")
          .pipe(Effect.andThen(plugin === "core" ? Effect.void : hub.publish(plugin)))

      return SettingsStore.of({
        open: Effect.fn("SettingsStore.open")(function* (plugin, given) {
          const documents = yield* Documents
          const credentials = yield* Credentials
          const names = secretsOf(plugin.settings)
          const section: Section = {
            settings: plugin.settings,
            fixed: yield* fixedBy(plugin, given),
            chosen: yield* documents.open("settings", Chosen, {}),
            secrets:
              names.length === 0 ? NO_SECRETS : yield* credentials.open("secrets", Secrets, {}),
          }
          sections.set(plugin.id, section)
          return Settings.of({
            of: <S extends SettingsSpec>() => {
              // The plugin that asks is the one this was opened for: its spec is `S`.
              const values = ([chosen, secrets]: readonly [Chosen, Secrets]) =>
                ({
                  ...valuesOf(section, chosen),
                  ...Object.fromEntries(names.map((name) => [name, secrets[name] ?? null])),
                }) as ValuesOf<S>
              return {
                get: Effect.map(Effect.all([section.chosen.get, section.secrets.get]), values),
                changes: section.chosen.changes.pipe(
                  Stream.zipLatest(section.secrets.changes),
                  Stream.map(values),
                ),
              }
            },
          })
        }),
        read: Effect.fn("SettingsStore.read")(function* (plugin) {
          const section = yield* sectionOf(plugin)
          const secrets = yield* section.secrets.get
          return {
            settings: section.settings,
            values: valuesOf(section, yield* section.chosen.get),
            fixed: Object.keys(section.fixed),
            secrets: secretsOf(section.settings).filter((name) => name in secrets),
          }
        }),
        save: Effect.fn("SettingsStore.save")(function* (plugin, values) {
          const section = yield* sectionOf(plugin)
          for (const [name, value] of Object.entries(values)) {
            const setting = section.settings[name]
            if (setting === undefined || !accepts(setting, value)) {
              return yield* Failure.of(refusal(name, setting, value))
            }
            if (name in section.fixed) {
              return yield* Failure.of(`daive.config.ts fixes "${name}".`)
            }
          }
          yield* section.chosen.update((chosen) => ({ ...chosen, ...values }))
          yield* tell(plugin)
        }),
        saveSecret: Effect.fn("SettingsStore.saveSecret")(function* (plugin, name, value) {
          const section = yield* sectionOf(plugin)
          if (section.settings[name]?.kind !== "secret") {
            return yield* Failure.of(`"${name}" is no secret of "${plugin}".`)
          }
          yield* section.secrets.update(({ [name]: _before, ...others }) =>
            value === null ? others : { ...others, [name]: value },
          )
          yield* tell(plugin)
        }),
      })
    }),
  )
}
