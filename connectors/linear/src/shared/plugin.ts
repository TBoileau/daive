import { connectionRpcs, defineConnector } from "@daive/sdk/plugin"
import { LinearMessages } from "./messages.ts"

const words = LinearMessages.text

/** Where Linear itself is. */
export const LINEAR = "https://linear.app"

export const linear = defineConnector("linear", {
  name: words("linear"),
  description: words("description"),
  settings: {
    clientId: {
      kind: "text",
      label: words("clientId"),
      initial: "",
      connects: true,
    },
    clientSecret: {
      kind: "secret",
      label: words("clientSecret"),
      help: words("clientSecretHint"),
      connects: true,
    },
    teams: {
      kind: "list",
      group: words("followed"),
      label: words("teams"),
      help: words("teamsHint"),
      pattern: "^[A-Za-z][A-Za-z0-9_]*$",
      placeholder: "ENG",
      initial: [],
    },
    overDays: {
      kind: "number",
      group: words("followed"),
      label: words("overDays"),
      help: words("overDaysHint"),
      unit: words("days"),
      initial: 14,
      min: 0,
      max: 90,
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
      initial: LINEAR,
    },
  },
  rpcs: connectionRpcs,
})
