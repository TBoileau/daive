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
    connected: "Connected",
    connectHint: (p: { service: string }) =>
      `Daive acts on ${p.service} in my name, and only when I ask.`,
    signIn: (p: { service: string }) => `Sign in with ${p.service}`,
    how: "How to connect",
    withApp: "Sign in with an app",
    withToken: "Use a token",
    createApp: (p: { service: string }) => `Create an app on ${p.service}, once`,
    openApp: (p: { service: string }) => `Create it on ${p.service}`,
    callback: "Callback",
    copyCallback: "Copy the callback",
    fillApp: "Copy what it gives here",
    signInStep: "Sign in",
    signInHint: (p: { service: string }) => `${p.service} asks me once what Daive may do.`,
    needsApp: "It needs the client ID of the app first.",
    enterCode: (p: { service: string }) => `${p.service} waits for this code:`,
    copyCode: "Copy the code",
    enterIt: "Enter it there",
    appUsed: "The app it signs in with",
    signingIn: (p: { service: string }) => `Signing in with ${p.service}`,
    signInFailed: (p: { service: string }) => `${p.service} did not sign me in`,
    backToSettings: "Back to its settings",
    token: "Token",
    makeToken: (p: { service: string }) => `Make one on ${p.service}`,
    tokenPlaceholder: "Paste the token",
    connect: "Connect",
    disconnect: "Disconnect",
    disconnectTitle: (p: { service: string }) => `Disconnect ${p.service}?`,
    disconnectBody:
      "Daive forgets the token it keeps in the keychain of this computer. Nothing changes on the service.",
    keptWhere: "It is kept in the keychain of this computer.",
  },
})
