import { defineMessages } from "@daive/ui/i18n"

/** The words of the shell and of its own pages. */
export const CoreMessages = defineMessages("core", {
  en: {
    core: "Daive",
    coreDescription: "The shell, and what every plugin relies on.",
    home: "Home",
    nothingWaits: "Nothing waits for you",
    nothingWaitsHint: "What needs you will show up here.",
    pageNotFound: "Page not found",
    pageNotFoundHint: "There is no page at this address.",
    backHome: "Go to Home",
    navClaude: "Claude",
    navAutomations: "Automations",
    navWork: "Work",
    navKnowledge: "Knowledge",
    navInterfaces: "Interfaces",
    navTooling: "Tooling",
    navContributing: "Contributing",
    plugins: "Plugins",
    pluginsHint: "What this project adds to Daive, as its daive.config.ts says.",
    pluginsUnreadable: "The plugins could not be read",
    noPlugin: "No plugin",
    noPluginHint: "List the ones you want in daive.config.ts, then start Daive again.",
    pluginRuns: "Running",
    pluginFailed: "Not running",
    configUnreadable: (p: { reason: string }) => `daive.config.ts is not used: ${p.reason}`,
    pluginPageFailed: (p: { plugin: string; reason: string }) =>
      `The pages of ${p.plugin} could not be loaded: ${p.reason}`,
  },
})
