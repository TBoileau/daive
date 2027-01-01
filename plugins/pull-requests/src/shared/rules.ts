import type { PullRequest, Verdict } from "./pullRequest.ts"

/** What keeps a pull request from being merged, the first to deal with first. */
export const BLOCKS = [
  "closed",
  "draft",
  "conflicts",
  "checksFailed",
  "changesAsked",
  "openThreads",
  "reviewMissing",
  "checksPending",
  "notLowest",
] as const
export type Block = (typeof BLOCKS)[number]

/** Where it stands: who has the next move. */
export const STAGES = [
  "draft",
  "toFix",
  "inReview",
  "checking",
  "stacked",
  "ready",
  "merged",
  "closed",
] as const
export type Stage = (typeof STAGES)[number]

type All = ReadonlyArray<PullRequest>

/** Those others may be stacked on, by branch: each pull request of a list asks for its own. */
const bases = new WeakMap<All, ReadonlyMap<string, All>>()
const basesIn = (all: All) => {
  const known = bases.get(all)
  if (known !== undefined) return known
  const found = new Map<string, Array<PullRequest>>()
  for (const pull of all) {
    if (pull.state !== "open" || pull.fork) continue
    const key = `${pull.place} ${pull.branch}`
    found.set(key, [...(found.get(key) ?? []), pull])
  }
  bases.set(all, found)
  return found
}

/** The one `pull` is stacked on: its base is the branch of another that is open. */
export const parentOf = (pull: PullRequest, all: All) =>
  basesIn(all)
    .get(`${pull.place} ${pull.base}`)
    ?.find(({ id }) => id !== pull.id)

/** Those stacked right on `pull`. */
export const childrenOf = (pull: PullRequest, all: All): All =>
  all.filter((one) => one.state === "open" && parentOf(one, all)?.id === pull.id)

/** The stack `pull` is in, the lowest first; itself alone when it is in none. */
export const stackOf = (pull: PullRequest, all: All): All => {
  // A set: two branches may each be the base of the other.
  const below = new Set([pull])
  for (let one = parentOf(pull, all); one && !below.has(one); one = parentOf(one, all)) {
    below.add(one)
  }
  const stack = new Set([...below].reverse())
  // What is added to a set while it is read is read too.
  for (const one of stack) {
    if (!below.has(one) || one === pull) for (const child of childrenOf(one, all)) stack.add(child)
  }
  return [...stack]
}

/** Those that failed, and that their source can run again. */
export const rerunnable = ({ checks }: PullRequest) =>
  checks.filter(({ state, run }) => state === "failed" && run !== undefined)

export const hasFailed = ({ checks }: PullRequest) => checks.some(({ state }) => state === "failed")

export const blocksOf = (pull: PullRequest, all: All): ReadonlyArray<Block> => {
  const holds: Readonly<Record<Block, boolean>> = {
    closed: pull.state !== "open",
    draft: pull.draft,
    conflicts: pull.conflicts === true,
    checksFailed: hasFailed(pull),
    changesAsked: pull.review === "changes",
    openThreads: pull.openThreads > 0,
    reviewMissing: pull.review === "required",
    checksPending: pull.conflicts === null || pull.checks.some(({ state }) => state === "pending"),
    // Merged first, the ones above would land in a branch, not where they are meant to.
    notLowest: parentOf(pull, all) !== undefined,
  }
  return BLOCKS.filter((block) => holds[block])
}

/** What its author has to deal with. */
const TO_FIX: ReadonlyArray<Block> = ["conflicts", "checksFailed", "changesAsked", "openThreads"]

export const stageOf = (pull: PullRequest, all: All): Stage => {
  if (pull.state !== "open") return pull.state
  if (pull.draft) return "draft"
  const blocks = blocksOf(pull, all)
  if (blocks.some((block) => TO_FIX.includes(block))) return "toFix"
  if (blocks.includes("reviewMissing")) return "inReview"
  if (blocks.includes("checksPending")) return "checking"
  return blocks.includes("notLowest") ? "stacked" : "ready"
}

/** Why it waits for me; `null` when the next move is someone else's. */
export const ASKS = ["review", "fix", "merge"] as const
export type Ask = (typeof ASKS)[number]

export const askOf = (pull: PullRequest, all: All, stage = stageOf(pull, all)): Ask | null => {
  if (stage === "merged" || stage === "closed" || stage === "draft") return null
  if (!pull.mine) return pull.reviewAsked ? "review" : null
  if (stage === "toFix") return "fix"
  return stage === "ready" ? "merge" : null
}

/** A pull request with what the others around it say of it. */
export interface Standing extends PullRequest {
  readonly stage: Stage
  readonly ask: Ask | null
  /** What keeps it from being merged. */
  readonly blocks: ReadonlyArray<Block>
}

export const standingIn = (all: All): ReadonlyArray<Standing> =>
  all.map((pull) => {
    const stage = stageOf(pull, all)
    return { ...pull, stage, ask: askOf(pull, all, stage), blocks: blocksOf(pull, all) }
  })

/** Whether its branch is in the repository: a fork has its own, and one that is over loses it. */
export const hasBranch = ({ state, fork, repository }: PullRequest) =>
  state === "open" && !fork && repository !== undefined

/** Nobody reviews their own. */
export const mayReview = ({ mine, state }: PullRequest) => !mine && state === "open"

/** Only an approval may say nothing. */
export const needsWords = (verdict: Verdict) => verdict !== "approve"
