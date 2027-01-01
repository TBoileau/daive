import { countBadge, defineWebPlugin } from "@daive/sdk/web"
import { Sparkles } from "lucide-react"
import { SkillsMessages } from "../shared/messages.ts"
import { skills } from "../shared/plugin.ts"
import { skillsAtom } from "./client.ts"
import { NewSkillPage } from "./NewSkillPage.tsx"
import { SkillPage } from "./SkillPage.tsx"
import { SkillsPage } from "./SkillsPage.tsx"

export default defineWebPlugin(skills, {
  catalogs: [SkillsMessages],
  pages: [
    { path: "/", component: SkillsPage, title: SkillsMessages.text("skills") },
    { path: "/+new", component: NewSkillPage, title: SkillsMessages.text("newSkill") },
    { path: "/:id", component: SkillPage, title: SkillsMessages.text("skills") },
  ],
  navigation: [
    {
      label: SkillsMessages.text("skills"),
      icon: Sparkles,
      category: "claude",
      badge: countBadge(skillsAtom, ({ skills }) => skills.length),
    },
  ],
})
