import { defineMessages } from "@daive/sdk/i18n"

/** The words of the spaces and of their orchestrators. */
export const SpacesMessages = defineMessages("spaces", {
  en: {
    spaces: "Spaces",
    space: "Space",
    description: "What I work on, all in one place, and who follows it for me.",
    notify: "Notify me",
    notifyHint: "When something waits for me in a space I am not looking at.",
    startsSession: "Start a session",
    startsSessionOn: (p: { item: string }) => `Start a session on ${p.item}`,
    limitReached: (p: { limit: number }) =>
      `It used the ${p.limit} % of the 5-hour limit it may use.`,
    resumeFirst: "This space is on standby. Let it go on first.",
  },
})
