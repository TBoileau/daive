import { RunMenu, TemplateBox, useLoadable, useRun, workOfAtom } from "@daive/sdk/web"
import { goesOn } from "@daive/sdk/work"
import { Button, DataList, List, RelativeTime, Row, StateMark } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { GitPullRequest } from "lucide-react"
import { titleOf } from "../../shared/issue.ts"
import { IssuesMessages } from "../../shared/messages.ts"
import { itemOf } from "../../shared/store.ts"
import { client, linksAtom } from "../client.ts"
import { Person, StateSelect } from "../Details.tsx"
import { LinkedRow } from "./LinkedRow.tsx"
import { type OfIssue, useIssueBox } from "./useIssueBox.ts"

/** An issue at a glance: where it is, and who or what works on it. */
export const LiveIssue = (props: OfIssue) => {
  const t = useT(IssuesMessages)
  const id = props.inputs.issue
  const box = useIssueBox(props)
  const update = useRun(client.mutation("UpdateIssue"))
  // What it is tied to is a part of it: without it, the rest is said all the same.
  const { value: links = null } = useLoadable(linksAtom(id))
  const { value: work = [] } = useLoadable(workOfAtom({ item: itemOf({ id }), runnable: null }))
  const atWork = work.filter(goesOn)
  const waitsFor = links?.blockedBy?.filter(({ over }) => over !== true) ?? []
  return (
    <TemplateBox {...box}>
      {({ issue, live }) => (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <StateSelect
              size="sm"
              aria-label={t("state")}
              issue={issue}
              target={live?.target ?? null}
              onChange={(patch) => void update.run({ payload: { id, patch } })}
            />
            {issue.mine || live === null ? null : (
              <Button
                size="sm"
                pending={update.pending}
                onClick={() => void update.run({ payload: { id, patch: { mine: true } } })}
              >
                {t("takeIt")}
              </Button>
            )}
            <RunMenu
              size="sm"
              variant="secondary"
              item={{ ...itemOf(issue), title: titleOf(issue) }}
            />
          </div>
          <DataList
            items={[
              {
                key: t("assignee"),
                value:
                  issue.assignee === null ? (
                    t(issue.mine ? "me" : "nobody")
                  ) : (
                    <Person {...issue.assignee} />
                  ),
              },
              ...(waitsFor.length === 0
                ? []
                : [{ key: t("blockedBy"), value: waitsFor.map(({ key }) => key).join(", ") }]),
            ]}
          />
          {links === null || links.pullRequests.length === 0 ? null : (
            <List
              variant="plain"
              aria-label={t("pullRequests")}
              items={links.pullRequests}
              getKey={({ id }) => id}
              renderRow={(one) => <LinkedRow linked={one} icon={GitPullRequest} />}
            />
          )}
          {atWork.length === 0 ? null : (
            <List
              variant="plain"
              aria-label={t("atWork")}
              items={atWork}
              getKey={({ href }) => href}
              renderRow={({ href, title, state, at }) => (
                <Row
                  href={href}
                  leading={<StateMark state={state} iconOnly />}
                  title={title}
                  trailing={<RelativeTime at={at} />}
                />
              )}
            />
          )}
        </div>
      )}
    </TemplateBox>
  )
}
