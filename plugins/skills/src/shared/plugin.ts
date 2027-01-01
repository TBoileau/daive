import { definePlugin, Failure, FileProblems, reads, WasVersion, writes } from "@daive/sdk/plugin"
import { Schema } from "effect"
import { Rpc, RpcGroup } from "effect/rpc"
import { SkillsMessages } from "./messages.ts"
import { isFilePath, ReadSkill, SKILL_NAME, Skill, SkillPlace } from "./skill.ts"

const byId = { id: Schema.String }
const Path = Schema.String.check(
  Schema.makeFilter(isFilePath, {
    expected: "a path in the folder of the skill, without hidden files: scripts/check.sh",
  }),
)

export const skills = definePlugin("skills", {
  name: SkillsMessages.text("skills"),
  description: SkillsMessages.text("description"),
  rpcs: RpcGroup.make(
    Rpc.make("ListSkills", {
      success: Schema.Struct({
        skills: Schema.Array(Skill),
        /** Where a skill may be created. */
        places: Schema.Array(SkillPlace),
        problems: FileProblems,
      }),
      error: Failure,
    }).pipe(
      reads(
        "Every skill of Claude Code: mine, those of the workspaces, those of its plugins, and the places where one may be created.",
      ),
    ),
    Rpc.make("ReadSkill", {
      payload: byId,
      success: ReadSkill,
      error: Failure,
    }).pipe(
      reads("A skill: its front matter, its instructions, and the names of its other files."),
    ),
    Rpc.make("CreateSkill", {
      payload: {
        place: Schema.String,
        name: Schema.String.check(Schema.isPattern(SKILL_NAME)),
        description: Schema.String,
        instructions: Schema.String,
      },
      success: Schema.String,
      error: Failure,
    }).pipe(
      writes(
        "Creates <name>/SKILL.md in the skills of `place`, one that ListSkills gives: ~/.claude/skills for `mine`, which every session of Claude Code then reads, or .claude/skills of a workspace. Gives its id.",
      ),
    ),
    Rpc.make("SaveSkill", {
      payload: {
        ...byId,
        /** The version that was read. */
        was: Schema.String,
        description: Schema.optionalKey(Schema.String),
        instructions: Schema.optionalKey(Schema.String),
      },
      error: Failure,
    }).pipe(
      writes(
        "Writes the SKILL.md of a skill where Claude Code reads it: its description, its instructions in Markdown, or both. What is not given stays as it is. `was` is the version ReadSkill gave.",
      ),
    ),
    Rpc.make("RemoveSkill", {
      payload: { ...byId, folder: Schema.String, files: Schema.Number },
      error: Failure,
    }).pipe(
      writes(
        "Deletes the folder of a skill from the disk, with all its files, for good. Of one that is a link, only the link goes. `folder` and `files` are the folder and the `count` ReadSkill gave.",
      ),
    ),
    Rpc.make("ReadSkillFile", {
      payload: { ...byId, path: Path },
      success: Schema.Struct({
        size: Schema.Number,
        /** `null` with why: what is not text, or is too large, is not shown. */
        text: Schema.NullOr(Schema.Struct({ content: Schema.String, version: Schema.String })),
        unshown: Schema.NullOr(Schema.Literals(["binary", "large"])),
      }),
      error: Failure,
    }).pipe(reads("Another file of a skill, by its path in the folder of the skill.")),
    Rpc.make("SaveSkillFile", {
      payload: { ...byId, path: Path, content: Schema.String, was: WasVersion },
      error: Failure,
    }).pipe(
      writes(
        "Writes a file in the folder of a skill: a script Claude may run with my rights, a reference it reads. `was` is the version ReadSkillFile gave, null for a new file.",
      ),
    ),
    Rpc.make("RemoveSkillFile", {
      payload: { ...byId, path: Path, size: Schema.Number },
      error: Failure,
    }).pipe(
      writes(
        "Deletes a file from the folder of a skill, for good. `size` is the one ReadSkill gave.",
      ),
    ),
  ),
})
