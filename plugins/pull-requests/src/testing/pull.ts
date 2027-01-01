import type { PullRequest } from "../shared/pullRequest.ts"

/** A pull request nothing blocks, on a branch of its name. */
export const pull = (name: string, over: Partial<PullRequest> = {}): PullRequest => ({
  id: `acme:${name}`,
  source: "acme",
  place: "acme:api",
  key: `api#${name}`,
  title: name,
  body: "",
  url: `https://acme.test/${name}`,
  state: "open",
  draft: false,
  author: { name: "ada", avatar: null },
  mine: false,
  reviewAsked: false,
  branch: name,
  base: "main",
  head: "c0ffee",
  review: "approved",
  openThreads: 0,
  checks: [{ name: "test", state: "passed", url: null }],
  conflicts: false,
  additions: 1,
  deletions: 1,
  createdAt: 0,
  updatedAt: 0,
  ...over,
})
