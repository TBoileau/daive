import { defineMessages } from "@daive/sdk/i18n"

export const GitHubMessages = defineMessages("github", {
  en: {
    github: "GitHub",
    description: "Brings the pull requests and the issues of my repositories.",
    repositories: "Repositories",
    repositoriesHint:
      "As owner/name, separated by commas. The one this project is cloned from when empty.",
    milestone: "Milestone",
    tokenHelp:
      "A fine-grained personal access token that may read and write Contents, Issues and Pull requests.",
    enterCode: "Type this code on GitHub to let Daive in:",
    copyCode: "Copy the code",
    openGitHub: "Open GitHub",
  },
})
