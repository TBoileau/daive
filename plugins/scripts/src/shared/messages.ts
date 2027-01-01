import { defineMessages } from "@daive/sdk/i18n"

export const ScriptsMessages = defineMessages("scripts", {
  en: {
    scripts: "Scripts",
    script: "Script",
    description: "Runs code of mine, which goes through the plugins with my permissions.",
    hint: "TypeScript of mine, that I start, that Claude calls as a tool, or that starts by itself with a hook.",
    add: "New script",
    create: "Create it",
    none: "No script yet",
    noneHint:
      "I write in TypeScript what never changes: it costs no quota and gives the same result.",
    unreadable: "The scripts could not be read",
    unknown: "There is no such script",
    code: "Code",
    codeHint:
      "It runs in a process of its own. What it takes, gives and may do is typed from what I choose below.",
    shortcuts: "⌘S saves, ⌘↵ tries",
    needsCode: "It needs code.",
    problems: (p: { count: number }) =>
      p.count === 1 ? "1 problem in the code" : `${p.count} problems in the code`,
    problemAt: (p: { line: number; problem: string }) => `Line ${p.line}: ${p.problem}`,
    neverAlone: (p: { name: string }) =>
      `Only I can start it, and it is no tool for Claude: it imports ${p.name}, and what that runs can change without its file changing.`,
    try: "Try it",
    tryHint: "It runs for real, with my permissions, in no workspace.",
    tryOn: (p: { items: string }) => `It works on something: I start it from there (${p.items}).`,
    trySaved: "Save and try",
    gave: "It gave",
    gaveNothing: "It ended well, and gives nothing.",
    failed: (p: { problem: string }) => `It did not end well. ${p.problem}`,
    seeRun: "See what it did",
    missingInput: "Something it needs is missing.",
  },
})
