import { TemplateBox, useLoadable } from "@daive/sdk/web"
import { actionIconOf, GroupLabel, List } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import type { Linked } from "../../shared/issue.ts"
import { IssuesMessages } from "../../shared/messages.ts"
import { issuesAtom, linksAtom } from "../client.ts"
import { LinkedRow } from "./LinkedRow.tsx"
import { type OfIssue, useIssueBox } from "./useIssueBox.ts"

/** What an issue waits for, and what waits for it. */
export const Dependencies = (props: OfIssue) => {
  const t = useT(IssuesMessages)
  const { issue, title, href } = useIssueBox(props)
  const { state, value, retry } = useLoadable(linksAtom(props.inputs.issue))
  const { value: all } = useLoadable(issuesAtom)
  const group = (label: string, some: ReadonlyArray<Linked> | null = null) =>
    some === null || some.length === 0 ? null : (
      <div className="flex flex-col gap-1">
        <GroupLabel>{label}</GroupLabel>
        <List
          variant="plain"
          aria-label={label}
          items={some}
          getKey={({ id }) => id}
          renderRow={(one) => (
            <LinkedRow linked={one} known={all?.issues.find(({ id }) => id === one.id)} />
          )}
        />
      </div>
    )
  return (
    <TemplateBox
      title={issue === undefined ? title : t("dependenciesOf", { key: issue.key })}
      icon={actionIconOf(props.template.icon)}
      {...{ href, state }}
      isEmpty={(links) => !links?.blockedBy?.length && !links?.blocks?.length}
      empty={(value?.blockedBy ?? null) === null ? t("linksUnknown") : t("noLinks")}
      errorTitle={t("linksUnreadable")}
      onRetry={retry}
    >
      {(links) => (
        <div className="flex flex-col gap-5">
          {group(t("blockedBy"), links?.blockedBy)}
          {group(t("blocks"), links?.blocks)}
        </div>
      )}
    </TemplateBox>
  )
}
