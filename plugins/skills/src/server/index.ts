import { literal } from "@daive/sdk/i18n"
import { Changes, defineServerPlugin, serveReferences } from "@daive/sdk/server"
import { Effect } from "effect"
import { SkillsMessages } from "../shared/messages.ts"
import { skills } from "../shared/plugin.ts"
import { skillHref } from "../shared/skill.ts"
import { makeSkills } from "./makeSkills.ts"

/** What answers the page of the skills, and follows them on the disk. */
export const answers = () =>
  skills.rpcs.toLayer(
    Effect.gen(function* () {
      const { publish } = yield* Changes
      const all = yield* makeSkills()
      yield* serveReferences({
        ...{ prefix: "skill", name: SkillsMessages.text("skill"), icon: "sparkles" },
        all: Effect.map(all.all, ({ found }) =>
          found.map(({ skill: { id, name, description, place } }) => ({
            // Its place is needed by those of another name alone: `@skill/review`.
            id: found.filter(({ skill }) => skill.name === name).length === 1 ? name : id,
            ...{ title: name, href: skillHref(id), state: null, icon: null, tint: null },
            detail: literal([place.name, description].filter(Boolean).join(": ")),
          })),
        ),
        read: Effect.fnUntraced(function* (id) {
          const { found } = yield* all.all
          const named = found.filter(({ skill }) => skill.name === id)
          const [one] = named
          const { skill, folder, instructions } = yield* all.read(
            one !== undefined && named.length === 1 ? one.skill.id : id,
          )
          return [`Skill ${skill.command}, in ${folder}. ${skill.description ?? ""}`, instructions]
            .map((part) => part.trim())
            .join("\n\n")
        }),
      })

      // Asked rather than watched: these folders come and go, with workspaces and plugins.
      let seen: string | null = null
      yield* all.mark.pipe(
        Effect.flatMap((now) => {
          const changed = seen !== null && seen !== now
          seen = now
          return changed ? publish : Effect.void
        }),
        Effect.ignore,
        Effect.andThen(Effect.sleep("5 seconds")),
        Effect.forever,
        Effect.forkScoped,
      )

      return {
        ListSkills: () =>
          Effect.map(all.all, ({ found, places, problems }) => ({
            skills: found.map(({ skill }) => skill),
            ...{ places, problems },
          })),
        ReadSkill: ({ id }) => all.read(id),
        CreateSkill: (given) => Effect.tap(all.create(given), publish),
        SaveSkill: ({ id, was, ...next }) => Effect.tap(all.save(id, was, next), publish),
        RemoveSkill: ({ id, ...known }) => Effect.tap(all.remove(id, known), publish),
        ReadSkillFile: ({ id, path }) => all.readFile(id, path),
        SaveSkillFile: ({ id, path, content, was }) =>
          Effect.tap(all.saveFile(id, path, content, was), publish),
        RemoveSkillFile: ({ id, path, size }) =>
          Effect.tap(all.removeFile(id, path, size), publish),
      }
    }),
  )

export default defineServerPlugin(skills, answers)
