import { defineMessages } from "@daive/sdk/i18n"

export const LinearMessages = defineMessages("linear", {
  en: {
    linear: "Linear",
    description: "Brings the issues of my Linear teams to Issues.",
    clientId: "Client ID",
    clientSecret: "Client secret",
    clientSecretHint: "Only if the app is not public. It is kept in the keychain of this computer.",
    followed: "What it brings",
    teams: "Teams",
    teamsHint: "Their keys, ENG for instance. All of mine when there is none.",
    overDays: "Keep what is over",
    overDaysHint: "How long an issue that is done or canceled stays in the list.",
    days: "days",
    reading: "How it reads",
    every: "Read every",
    everyHint: "Linear is asked again that often.",
    minutes: "min",
    address: "Address",
    addressHint: "Where Linear is.",
    cycle: "Cycle",
    project: "Project",
    estimate: "Estimate",
    due: "Due",
    appHelp: "An OAuth app of my workspace, which I name as I want, with the callback below.",
    tokenHelp: "A personal API key, made in Linear under Settings, Security and access.",
  },
})
