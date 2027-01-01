import { type Condition, defineStore, ME, viewHref } from "@daive/sdk/work"
import { type Issue, isOpen, issueHref, NOTES_TARGET, STATE_TYPES, titleOf } from "./issue.ts"
import { IssuesMessages } from "./messages.ts"

const words = IssuesMessages.text

/**
 * Where it lives, as people say it: `ENG`, `acme/api`. My notes live nowhere: a workspace that took
 * those of one place would take them all.
 */
export const placeOf = ({ source, target }: Issue) =>
  target === NOTES_TARGET ? null : target.slice(source.length + 1)

const OPEN = {
  field: "state",
  operator: "is",
  values: STATE_TYPES.filter(isOpen),
} as const satisfies Condition

/** An issue, as a store knows it. */
export const itemOf = ({ id }: Pick<Issue, "id">) => ({ store: issuesStore.id, id })

/** The issues, whatever they come from. */
export const issuesStore = defineStore<Issue>({
  id: "issues.issues",
  name: words("issues"),
  one: words("issue"),
  prefix: "issue",
  icon: "circle-dot",
  place: "isolated",
  href: "/issues",
  fields: [
    {
      name: "state",
      label: words("state"),
      type: "choice",
      options: STATE_TYPES.map((type) => ({ value: type, label: words(type) })),
      read: ({ state }) => state.type,
    },
    {
      name: "status",
      label: words("status"),
      type: "choice",
      read: ({ state }) => state.name,
    },
    {
      name: "priority",
      label: words("priority"),
      type: "choice",
      options: ([1, 2, 3, 4, 0] as const).map((priority) => ({
        value: `${priority}`,
        label: words(`priority${priority}`),
      })),
      read: ({ priority }) => `${priority}`,
    },
    {
      name: "assignee",
      label: words("assignee"),
      type: "choice",
      people: true,
      read: ({ assignee, mine }) => [
        ...(assignee === null ? [] : [assignee.name]),
        ...(mine ? [ME] : []),
      ],
    },
    { name: "labels", label: words("labels"), type: "choice", read: ({ labels }) => labels },
    {
      name: "project",
      label: words("project"),
      type: "choice",
      read: ({ project }) => project ?? null,
    },
    {
      name: "milestone",
      label: words("milestone"),
      type: "choice",
      read: ({ milestone }) => milestone ?? null,
    },
    { name: "place", label: words("place"), type: "choice", read: placeOf },
    { name: "source", label: words("source"), type: "choice", read: ({ source }) => source },
    { name: "title", label: words("title"), type: "text", read: ({ title }) => title },
    { name: "created", label: words("created"), type: "date", read: ({ createdAt }) => createdAt },
    { name: "updated", label: words("updated"), type: "date", read: ({ updatedAt }) => updatedAt },
  ],
  belongs: ["project", "place", "labels"],
  item: (issue) => ({
    id: issue.id,
    key: issue.key,
    title: titleOf(issue),
    href: issueHref(issue.id),
    over: !isOpen(issue.state.type),
    ...(issue.url === null ? {} : { url: issue.url }),
    ...(issue.pullRequests === undefined ? {} : { links: issue.pullRequests }),
  }),
  views: [
    { id: "issues.open", name: words("viewOpen"), conditions: [OPEN] },
    {
      id: "issues.mine",
      name: words("viewMine"),
      conditions: [OPEN, { field: "assignee", operator: "is", values: [ME] }],
    },
    { id: "issues.all", name: words("viewAll"), conditions: [] },
  ],
})

/** The issues of someone, as the store calls them. */
export const assignedHref = (name: string) =>
  viewHref(issuesStore, "issues.open", [{ field: "assignee", operator: "is", values: [name] }])
