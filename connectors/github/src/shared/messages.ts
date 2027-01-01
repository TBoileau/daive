import { defineMessages } from "@daive/sdk/i18n"

export const GitHubMessages = defineMessages("github", {
  en: {
    github: "GitHub",
    user: "GitHub user",
    description: "Brings the pull requests and the issues of my repositories.",
    repositories: "Repositories",
    repositoriesHint: "As owner/name. The one this project is cloned from when there is none.",
    clientId: "Client ID",
    clientSecret: "Client secret",
    clientSecretHint:
      "With it I sign in in one click. Without it GitHub asks me to type a code. It is kept in the keychain of this computer.",
    followed: "What it brings",
    pulls: "Pull requests",
    pullsHint: "To Pull Requests.",
    issues: "Issues",
    issuesHint: "To Issues. Turn it off when the issues are somewhere else.",
    over: "Keep what is over",
    overHint:
      "How many closed issues, and how many closed pull requests, stay for each repository.",
    reading: "How it reads",
    every: "Read every",
    everyHint: "GitHub is asked again that often.",
    minutes: "min",
    address: "Address",
    addressHint: "The one of my company, when it has its own GitHub.",
    milestone: "Milestone",
    tokenHelp:
      "A fine-grained personal access token that may read and write Contents, Issues, Pull requests and Actions.",
    appHelp:
      "A GitHub App of mine. The page opens filled in: I name it, create it, then install it on my repositories. To sign in without a secret, turn on Device Flow there.",
  },
})
