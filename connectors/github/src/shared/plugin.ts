import { connectionRpcs, defineConnector } from "@daive/sdk/plugin"
import { GitHubMessages } from "./messages.ts"

const words = GitHubMessages.text

/** Where GitHub itself is; a company may have its own. */
export const GITHUB = "https://github.com"

export const github = defineConnector("github", {
  name: words("github"),
  description: words("description"),
  settings: {
    clientId: {
      kind: "text",
      label: words("clientId"),
      placeholder: "Iv23…",
      initial: "",
      connects: true,
    },
    clientSecret: {
      kind: "secret",
      label: words("clientSecret"),
      help: words("clientSecretHint"),
      connects: true,
    },
    repositories: {
      kind: "list",
      group: words("followed"),
      label: words("repositories"),
      help: words("repositoriesHint"),
      pattern: "^[\\w.-]+/[\\w.-]+$",
      placeholder: "owner/name",
      initial: [],
    },
    pulls: {
      kind: "toggle",
      group: words("followed"),
      label: words("pulls"),
      help: words("pullsHint"),
      initial: true,
    },
    issues: {
      kind: "toggle",
      group: words("followed"),
      label: words("issues"),
      help: words("issuesHint"),
      initial: true,
    },
    over: {
      kind: "number",
      group: words("followed"),
      label: words("over"),
      help: words("overHint"),
      initial: 20,
      min: 0,
      max: 100,
    },
    every: {
      kind: "number",
      group: words("reading"),
      label: words("every"),
      help: words("everyHint"),
      unit: words("minutes"),
      initial: 1,
      min: 1,
      max: 120,
    },
    url: {
      kind: "text",
      group: words("reading"),
      label: words("address"),
      help: words("addressHint"),
      pattern: "^(https://[^/\\s]+|http://(127\\.0\\.0\\.1|localhost)(:\\d+)?)$",
      initial: GITHUB,
    },
  },
  rpcs: connectionRpcs,
})
