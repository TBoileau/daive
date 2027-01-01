import { useT } from "@daive/ui/i18n/react"
import type { LucideIcon } from "@daive/ui/types"
import { FolderGit2, Plug, User } from "lucide-react"
import { SkillsMessages } from "../shared/messages.ts"
import type { SkillPlace } from "../shared/skill.ts"

export const PLACE_ICONS: Readonly<Record<SkillPlace["kind"], LucideIcon>> = {
  mine: User,
  workspace: FolderGit2,
  plugin: Plug,
}

/** How a place is called. */
export const usePlaceName = () => {
  const t = useT(SkillsMessages)
  return ({ kind, name }: SkillPlace) =>
    kind === "mine" ? t("mine") : kind === "plugin" ? t("plugin", { name }) : name
}
