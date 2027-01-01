import { defineMessages } from "../i18n/index.ts"

/** The words of the templates that stores and what runs have with nothing declared. */
export const WorkTemplatesMessages = defineMessages("work-templates", {
  en: {
    list: (p: { items: string }) => `List of ${p.items.toLowerCase()}`,
    listHint: "Those of a view, one per line.",
    table: (p: { items: string }) => `Table of ${p.items.toLowerCase()}`,
    tableHint: "Those of a view, with what each holds.",
    number: (p: { items: string }) => `Number of ${p.items.toLowerCase()}`,
    numberHint: "How many a view has.",
    progress: (p: { kind: string }) => `Last runs of one ${p.kind.toLowerCase()}`,
    progressHint: "What it did last, and does now.",
    view: "View",
    most: "How many at most",
  },
})
