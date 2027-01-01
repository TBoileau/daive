import { addons } from "storybook/manager-api"
import { create } from "storybook/theming"

const dark = window.matchMedia("(prefers-color-scheme: dark)").matches

/** Storybook's own frame, in the colors of the kit. */
addons.setConfig({
  theme: create({
    base: dark ? "dark" : "light",
    brandTitle: "Daive UI",
    brandUrl: "./",
    fontBase: "ui-sans-serif, system-ui, sans-serif",
    fontCode: "ui-monospace, 'SF Mono', Menlo, monospace",
    colorPrimary: "#7c3aed",
    colorSecondary: "#7c3aed",
    appBg: dark ? "#111113" : "#f7f7f8",
    appContentBg: dark ? "#18181b" : "#ffffff",
    appBorderRadius: 12,
    inputBorderRadius: 8,
  }),
  sidebar: { showRoots: true },
})
