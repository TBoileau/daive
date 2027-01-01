import type { CoreValues } from "./settings.ts"

/** Keeps the theme where `index.html` reads it before the first frame, and applies it now. */
export const applyTheme = (theme: CoreValues["theme"]) => {
  if (localStorage.getItem("daive.theme") === theme) return
  localStorage.setItem("daive.theme", theme)
  dispatchEvent(new Event("daive:theme"))
}
