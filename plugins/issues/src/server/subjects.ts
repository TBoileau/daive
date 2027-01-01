import { serveSubjects } from "@daive/sdk/server"
import { Effect } from "effect"
import { type Issue, isOpen } from "../shared/issue.ts"
import { IssuesMessages } from "../shared/messages.ts"
import { issuesStore } from "../shared/store.ts"

const words = IssuesMessages.text

/** What a space can be about, among the issues: a project, a milestone, a team or a repository. */
export const serveIssueSubjects = Effect.fnUntraced(function* (
  items: Effect.Effect<ReadonlyArray<Issue>>,
) {
  const shared = { items, isOver: ({ state }: Issue) => !isOpen(state.type) }
  yield* serveSubjects(issuesStore, {
    ...{ ...shared, id: "issues.project", name: words("project"), icon: "folder" },
    by: [["project"]],
    isClosed: ({ closed }) => closed?.includes("project") === true,
  })
  yield* serveSubjects(issuesStore, {
    ...{ ...shared, id: "issues.milestone", name: words("milestone"), icon: "milestone" },
    // Two projects may each have a "Beta"; without projects, it is of a repository.
    by: [["project", "milestone"], ["place", "milestone"], ["milestone"]],
    isClosed: ({ closed }) => closed?.includes("milestone") === true,
  })
  yield* serveSubjects(issuesStore, {
    ...{ id: "issues.place", name: words("place"), icon: "box", items },
    by: [["place"]],
  })
})
