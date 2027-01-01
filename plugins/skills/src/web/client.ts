import { pluginClient } from "@daive/sdk/web"
import { Atom } from "effect/reactivity"
import { skills } from "../shared/plugin.ts"

export const client = pluginClient(skills)

export const skillsAtom = client.query("ListSkills", undefined)
export const skillAtom = Atom.family((id: string) => client.query("ReadSkill", { id }))
/** By the JSON of its skill and its path: a family knows a text again, not an object. */
export const fileAtom = Atom.family((of: string) => {
  const [id = "", path = ""] = JSON.parse(of) as ReadonlyArray<string>
  return client.query("ReadSkillFile", { id, path })
})
