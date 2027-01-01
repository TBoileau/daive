import { defineMessages } from "../i18n/index.ts"

/** The words of what the SDK draws for every connector. */
export const SdkMessages = defineMessages("sdk", {
  en: {
    readAt: (p: { when: string }) => `Read ${p.when}`,
    sourceFails: (p: { source: string; reason: string }) =>
      `${p.source} could not be read: ${p.reason}`,
    sourceKept: (p: { when: string }) => `What is shown was read ${p.when}.`,
    comments: "Comments",
    noComment: "No comment yet.",
    commentPlaceholder: "Write a comment",
    comment: "Comment",
    connection: "Connection",
    connectionUnreadable: "The connection could not be read",
    connectedAs: (p: { name: string }) => `Connected as ${p.name}`,
    notConnected: "Not connected",
    connectHint: (p: { service: string }) =>
      `Daive acts on ${p.service} in my name, and only when I ask.`,
    signIn: (p: { service: string }) => `Sign in with ${p.service}`,
    noApp: (p: { service: string }) =>
      `Signing in needs an app on ${p.service}: give its id in daive.config.ts, or use a token.`,
    orToken: "Or use a token",
    tokenPlaceholder: "Paste the token",
    connect: "Connect",
    disconnect: "Disconnect",
    disconnectTitle: (p: { service: string }) => `Disconnect ${p.service}?`,
    disconnectBody:
      "Daive forgets the token it keeps on this computer. Nothing changes on the service.",
    keptWhere: "The token stays on this computer, out of the project.",
  },
})
