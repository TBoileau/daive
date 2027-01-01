import preview from "../../.storybook/preview.tsx"
import { InlineStatus, SavedMark } from "../../src/index.ts"
import { NOW } from "../support/args.ts"

const meta = preview.meta({
  title: "Feedback/InlineStatus",
  component: InlineStatus,
  subcomponents: { SavedMark },
  args: { state: "saved" },
})

export const Saved = meta.story({})
export const Saving = meta.story({ args: { state: "saving" } })
export const Failed = meta.story({ args: { state: { error: "The disk is full." } } })
/** A tick that goes away by itself. */
export const Mark = meta.story({ render: () => <SavedMark at={NOW} label="Saved" /> })
