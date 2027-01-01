import { Monitor, Moon, Sun } from "lucide-react"
import type { CoreValues } from "./settings.ts"

export const THEMES = [
  { value: "system", label: "themeSystem", icon: Monitor },
  { value: "light", label: "themeLight", icon: Sun },
  { value: "dark", label: "themeDark", icon: Moon },
] as const

/** Keeps the theme where `index.html` reads it before the first frame, and applies it now. */
export const applyTheme = (theme: CoreValues["theme"]) => {
  if (localStorage.getItem("daive.theme") === theme) return
  localStorage.setItem("daive.theme", theme)
  dispatchEvent(new Event("daive:theme"))
}
