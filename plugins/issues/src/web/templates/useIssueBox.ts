import type { TemplateGiven } from "@daive/sdk/contracts/ui"
import { useLoadable } from "@daive/sdk/web"
import { actionIconOf } from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { issueHref, titleOf } from "../../shared/issue.ts"
import { IssuesMessages } from "../../shared/messages.ts"
import { issueAtom } from "../client.ts"
import { stateIcon } from "../look.tsx"

export type OfIssue = TemplateGiven<{ readonly issue: string }>

/** What a template about one issue says in its frame. */
export const useIssueBox = ({ template, inputs: { issue: id } }: OfIssue) => {
  const t = useT(IssuesMessages)
  const text = useText()
  const { state, value, retry } = useLoadable(issueAtom(id))
  const issue = value?.issue
  return {
    issue,
    title: issue === undefined ? text(template.name) : titleOf(issue),
    icon: issue === undefined ? actionIconOf(template.icon) : stateIcon(issue.state.type),
    href: issueHref(id),
    state,
    errorTitle: t("unreadable"),
    onRetry: retry,
  }
}
