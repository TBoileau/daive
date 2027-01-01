import { readFile } from "node:fs/promises"
import { isAbsolute, join, normalize } from "node:path"
import { Option, Schema } from "effect"

/**
 * The plugins of Claude Code, as it keeps them: `plugins/installed_plugins.json` of its folder has
 * them all, `settings.json` says which are off.
 */
const Install = Schema.Struct({
  installPath: Schema.String,
  /** The project it was installed for; everywhere without one. */
  projectPath: Schema.optionalKey(Schema.String),
})
const Installed = Schema.Struct({
  plugins: Schema.Record(Schema.String, Schema.Union([Schema.Array(Install), Install])),
})
const Enabled = Schema.Struct({
  enabledPlugins: Schema.optionalKey(Schema.Record(Schema.String, Schema.Unknown)),
})
const Manifest = Schema.Struct({
  name: Schema.optionalKey(Schema.String),
  skills: Schema.optionalKey(Schema.Union([Schema.String, Schema.Array(Schema.String)])),
})

/** `null` for a file that is not there, or that another version of Claude Code writes otherwise. */
const readAs = async <A>(file: string, schema: Schema.Codec<A, unknown>): Promise<A | null> => {
  const text = await readFile(file, "utf8").catch(() => "")
  return Option.getOrNull(Schema.decodeUnknownOption(Schema.fromJsonString(schema))(text))
}

interface ClaudePlugin {
  /** `tools@market` */
  readonly id: string
  /** What its skills are called after: `/tools:review`. */
  readonly name: string
  readonly folder: string
  /** From its folder: where its skills are, or a skill itself. */
  readonly skills: ReadonlyArray<string>
}

/** Those that are on, for me or for one of the folders I work in. */
export const claudePluginsIn = async (
  claudeFolder: string,
  workspaces: ReadonlyArray<string>,
): Promise<ReadonlyArray<ClaudePlugin>> => {
  const installed = await readAs(join(claudeFolder, "plugins/installed_plugins.json"), Installed)
  const { enabledPlugins = {} } = (await readAs(join(claudeFolder, "settings.json"), Enabled)) ?? {}
  const plugins = Object.entries(installed?.plugins ?? {}).map(async ([id, given]) => {
    const installs = Array.isArray(given)
      ? (given as ReadonlyArray<typeof Install.Type>)
      : [given as typeof Install.Type]
    const mine = installs.find(
      ({ installPath, projectPath }) =>
        isAbsolute(installPath) && (projectPath === undefined || workspaces.includes(projectPath)),
    )
    if (mine === undefined || enabledPlugins[id] === false) return []
    const manifest = await readAs(join(mine.installPath, ".claude-plugin/plugin.json"), Manifest)
    return [
      {
        id,
        name: manifest?.name ?? id.replace(/@.*$/, ""),
        folder: mine.installPath,
        skills: [
          ...new Set([
            "skills",
            ...[manifest?.skills ?? []].flat().map((path) => normalize(path).replace(/\/$/, "")),
          ]),
        ],
      },
    ]
  })
  return (await Promise.all(plugins)).flat()
}
