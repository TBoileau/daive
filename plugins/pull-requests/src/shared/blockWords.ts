import type { Block } from "./rules.ts"

/** The sentence that says each block, in the catalog of the plugin. */
export const BLOCK_WORDS = {
  closed: "blockClosed",
  draft: "blockDraft",
  conflicts: "blockConflicts",
  checksFailed: "blockChecksFailed",
  changesAsked: "blockChangesAsked",
  openThreads: "blockOpenThreads",
  reviewMissing: "blockReviewMissing",
  checksPending: "blockChecksPending",
  notLowest: "blockNotLowest",
} as const satisfies Record<Block, string>
