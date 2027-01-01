import { Schema } from "effect"

/** What Claude Code reads of a skill, in its folder. */
export const SKILL_FILE = "SKILL.md"

/** How a new skill is called, and typed after `/`: the shape Claude Code asks for. */
export const SKILL_NAME = /^[a-z0-9][a-z0-9-]{0,63}$/

const folded = (path: string) => path.normalize("NFKC").toUpperCase()

/**
 * Whether `path` names another file of a skill, from its folder. Hidden ones are not shown, so not
 * written either; on the disk of a Mac `skill.md` is `SKILL.md`, and so is `ſkill.md`.
 */
export const isFilePath = (path: string) =>
  path.length <= 300 &&
  folded(path) !== folded(SKILL_FILE) &&
  path.split("/").every((part) => /^[^.\\\p{Cc}][^\\\p{Cc}]*$/u.test(part))

export const PLACE_KINDS = ["mine", "workspace", "plugin"] as const

/** Where skills come from. */
export const SkillPlace = Schema.Struct({
  /** `mine`, `workspace:api`, `plugin:tools@market` */
  id: Schema.String,
  kind: Schema.Literals(PLACE_KINDS),
  /** Of the workspace or the plugin; empty for what is mine. */
  name: Schema.String,
})
export type SkillPlace = typeof SkillPlace.Type

export const Skill = Schema.Struct({
  /** Its place, then its folder there: `workspace:api/review`. */
  id: Schema.String,
  place: SkillPlace,
  name: Schema.String,
  /** What one types to call it: `/review`, `/tools:review`. */
  command: Schema.String,
  /** What tells Claude when to use it; `null` when its front matter cannot be read. */
  description: Schema.NullOr(Schema.String),
})
export type Skill = typeof Skill.Type

/** Those of a plugin of Claude Code are replaced by its next version. */
export const isReadOnly = ({ place }: Pick<Skill, "place">) => place.kind === "plugin"

export const SkillFile = Schema.Struct({
  path: Schema.String,
  size: Schema.Number,
  changedAt: Schema.Number,
  /** It leads somewhere else: it is never followed. */
  link: Schema.Boolean,
})
export type SkillFile = typeof SkillFile.Type

/** All a page shows of a skill. */
export const ReadSkill = Schema.Struct({
  skill: Skill,
  /** Where it is, links followed. */
  folder: Schema.String,
  /** It is listed by a link: to remove it takes the link alone. */
  linked: Schema.Boolean,
  version: Schema.String,
  /** The YAML at the top of SKILL.md, as it is written. */
  frontMatter: Schema.String,
  instructions: Schema.String,
  /** Those beside SKILL.md. */
  files: Schema.Array(SkillFile),
  /** How many it has with SKILL.md. */
  count: Schema.Number,
  /** It has more files than those. */
  more: Schema.Boolean,
})
export type ReadSkill = typeof ReadSkill.Type

export const skillHref = (id: string) => `/skills/${encodeURIComponent(id)}`

/** No id starts with a `+`. */
export const NEW_SKILL = "/skills/+new"
