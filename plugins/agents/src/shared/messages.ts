import { defineMessages } from "@daive/sdk/i18n"

export const AgentsMessages = defineMessages("agents", {
  en: {
    agents: "Agents",
    agent: "Agent",
    description: "Tells Claude Code what to do, as often as I need it.",
    hint: "Instructions for Claude Code, that I start, or that start by themselves with a hook.",
    add: "New agent",
    create: "Create it",
    none: "No agent yet",
    noneHint: "I write what to do once, then start it on an issue, a pull request, or nothing.",
    unreadable: "The agents could not be read",
    unknown: "There is no such agent",
    instructions: "Instructions",
    instructionsHint:
      "What it does, in Markdown. It is told besides what it works on, what it starts with and the variables of the project.",
    instructionsExample: "Read the issue, then comment what is missing.",
    needsInstructions: "It needs instructions.",
    model: "Model",
    modelHint: "The stronger, the slower and the more of my quota it takes.",
    byDefault: "The one of my settings",
    tools: "Tools of Claude Code",
    toolsHint: "It may read the project without any. My permissions say which ones ask me first.",
    pickTools: "Change a file, run a command",
  },
})
