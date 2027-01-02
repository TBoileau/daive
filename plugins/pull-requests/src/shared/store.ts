import { type Condition, defineStore, ME, viewHref } from "@daive/sdk/work"
import { PullRequestsMessages } from "./messages.ts"
import { pullHref, titleOf } from "./pullRequest.ts"
import { ASKS, STAGES, type Standing } from "./rules.ts"

const words = PullRequestsMessages.text

const OPEN = {
  field: "stage",
  operator: "is",
  values: STAGES.filter((stage) => stage !== "merged" && stage !== "closed"),
} as const satisfies Condition

const ASK_WORDS = { review: "askReview", fix: "askFix", merge: "askMerge" } as const

/** A pull request, as a store knows it. */
export const itemOf = ({ id }: Pick<Standing, "id">) => ({ store: pullsStore.id, id })

/** Its repository, as people say it: `acme/api`. */
export const placeOf = ({ source, place }: Pick<Standing, "source" | "place">) =>
  place.slice(source.length + 1)

/** The pull requests, whatever they come from. */
export const pullsStore = defineStore<Standing>({
  id: "pull-requests.pulls",
  name: words("pullRequests"),
  one: words("pullRequest"),
  prefix: "pr",
  icon: "git-pull-request",
  place: "branch",
  href: "/pull-requests",
  fields: [
    {
      name: "stage",
      label: words("stage"),
      type: "choice",
      options: STAGES.map((stage) => ({ value: stage, label: words(stage) })),
      read: ({ stage }) => stage,
    },
    {
      name: "ask",
      label: words("showWaiting"),
      type: "choice",
      options: ASKS.map((ask) => ({ value: ask, label: words(ASK_WORDS[ask]) })),
      read: ({ ask }) => ask,
    },
    {
      name: "reviewers",
      label: words("reviewers"),
      type: "choice",
      people: true,
      read: ({ reviewers = [], reviewAsked }) => [...reviewers, ...(reviewAsked ? [ME] : [])],
    },
    {
      name: "author",
      label: words("author"),
      type: "choice",
      people: true,
      read: ({ author, mine }) => [author.name, ...(mine ? [ME] : [])],
    },
    {
      name: "place",
      label: words("createIn"),
      type: "choice",
      read: placeOf,
    },
    { name: "branch", label: words("branch"), type: "text", read: ({ branch }) => branch },
    { name: "base", label: words("base"), type: "choice", read: ({ base }) => base },
    { name: "source", label: words("source"), type: "choice", read: ({ source }) => source },
    { name: "title", label: words("title"), type: "text", read: ({ title }) => title },
    { name: "created", label: words("created"), type: "date", read: ({ createdAt }) => createdAt },
    { name: "updated", label: words("updated"), type: "date", read: ({ updatedAt }) => updatedAt },
  ],
  belongs: ["place"],
  item: (pull) => ({
    ...{ id: pull.id, key: pull.key, title: titleOf(pull), href: pullHref(pull.id) },
    url: pull.url,
    over: pull.stage === "merged" || pull.stage === "closed",
  }),
  views: [
    { id: "pull-requests.open", name: words("showOpen"), conditions: [OPEN] },
    {
      id: "pull-requests.mine",
      name: words("showMine"),
      conditions: [OPEN, { field: "author", operator: "is", values: [ME] }],
    },
    {
      id: "pull-requests.ready",
      name: words("ready"),
      conditions: [{ field: "stage", operator: "is", values: ["ready"] }],
    },
    {
      id: "pull-requests.waiting",
      name: words("showWaiting"),
      conditions: [{ field: "ask", operator: "notEmpty", values: [] }],
    },
    {
      id: "pull-requests.review",
      name: words("showReview"),
      conditions: [OPEN, { field: "reviewers", operator: "is", values: [ME] }],
    },
    { id: "pull-requests.all", name: words("showAll"), conditions: [] },
  ],
})

/** The open ones of someone, as the store calls them. */
export const authorHref = (name: string) =>
  viewHref(pullsStore, "pull-requests.open", [{ field: "author", operator: "is", values: [name] }])
