import {
  Archive,
  Bell,
  Bot,
  GitBranch,
  GitMerge,
  Play,
  Plus,
  Search,
  Settings,
  Trash2,
  Zap,
} from "lucide-react"

const ICONS = { Archive, Bell, Bot, GitBranch, GitMerge, Play, Plus, Search, Settings, Trash2, Zap }

/** An icon prop as a list to pick from in the Controls panel. */
export const iconArg = {
  options: ["none", ...Object.keys(ICONS)],
  mapping: { none: undefined, ...ICONS },
  control: { type: "select" },
} as const

/** A prop shown in the table without a control: a node, a function. */
export const noControl = { control: false } as const

/**
 * For a story that leaves a menu or a list open: Radix hides the page behind it and holds the
 * focus inside, which axe cannot see.
 */
export const MENU_OPEN = {
  a11y: { config: { rules: [{ id: "aria-hidden-focus", enabled: false }] } },
}

/** Story times are read from here: the same on every run. */
export const NOW = Date.now()
export const MINUTE = 60_000
export const HOUR = 60 * MINUTE
export const DAY = 24 * HOUR
