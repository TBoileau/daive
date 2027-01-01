import { useSyncExternalStore } from "react"
import type { ToView } from "./frame/messages.ts"

const TOKENS = [
  ...["canvas", "surface", "raised", "sunken", "hover", "overlay", "selected"],
  ...["border", "border-subtle", "border-strong", "text-primary", "text-secondary"],
  ...["text-tertiary", "primary", "primary-fg", "primary-hover", "accent", "accent-soft"],
  ...["accent-text", "link", "focus", "field", "field-line", "shadow-xs", "shadow-sm"],
  ...["success", "warning", "danger", "info", "neutral"].flatMap((tone) => [
    ...[tone, `${tone}-soft`, `${tone}-line`, `${tone}-dot`],
  ]),
  ...[1, 2, 3, 4, 5, 6].map((color) => `chart-${color}`),
].map((name) => `--daive-${name}`)

const isDark = () => document.documentElement.dataset.theme === "dark"

const subscribe = (tell: () => void) => {
  const observer = new MutationObserver(tell)
  observer.observe(document.documentElement, { attributeFilter: ["data-theme"] })
  return () => observer.disconnect()
}

const read = (dark: boolean): ToView["theme"] => {
  const style = getComputedStyle(document.documentElement)
  return {
    dark,
    tokens: Object.fromEntries(TOKENS.map((name) => [name, style.getPropertyValue(name)])),
  }
}
const themes = new Map<boolean, ToView["theme"]>()

/** The colors of the app, for a frame that cannot read them. */
export const useTheme = () => {
  const dark = useSyncExternalStore(subscribe, isDark)
  const theme = themes.get(dark) ?? read(dark)
  themes.set(dark, theme)
  return theme
}
