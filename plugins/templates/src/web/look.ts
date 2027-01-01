import { actionIconOf } from "@daive/ui"
import { KIND_ICONS, type Template } from "../shared/template.ts"

export const templateIcon = ({ icon, kind }: Pick<Template, "icon" | "kind">) =>
  actionIconOf(icon ?? KIND_ICONS[kind])
