import type { PageProps } from "@daive/sdk/contracts/ui"
import { HomeButton, RunMenu, SourceMark, TemplateSlot, useLoadable } from "@daive/sdk/web"
import { AsyncContent, Button, ListSkeleton, Page, PageHeader } from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { ExternalLink } from "lucide-react"
import { titleOf } from "../shared/issue.ts"
import { IssuesMessages } from "../shared/messages.ts"
import { itemOf } from "../shared/store.ts"
import { issueAtom } from "./client.ts"
import { IssueStateBadge } from "./look.tsx"

/** What says which issue it is; the rest is a template. */
export const IssuePage = ({ params }: PageProps) => {
  const t = useT(IssuesMessages)
  const text = useText()
  const id = params.id ?? ""
  const { state, value, retry } = useLoadable(issueAtom(id))
  // The page stays while it is read again, or cannot be: what is written in it stays too.
  if (value === undefined) {
    return (
      <AsyncContent
        state={state}
        skeleton={<ListSkeleton />}
        errorTitle={t("unreadable")}
        onRetry={retry}
      >
        {() => null}
      </AsyncContent>
    )
  }
  const { issue, source } = value
  return (
    <Page
      header={
        <PageHeader
          size="detail"
          breadcrumb={[{ label: t("issues"), href: "/issues" }]}
          title={issue.title}
          description={
            <span className="inline-flex items-center gap-1.5">
              <SourceMark source={issue.source} />
              {issue.key}
            </span>
          }
          documentTitle={titleOf(issue)}
          status={<IssueStateBadge state={issue.state} />}
          actions={
            <>
              {issue.url === null ? null : (
                <Button href={issue.url} target="_blank" iconEnd={ExternalLink}>
                  {t("openIn", { source: text(source) })}
                </Button>
              )}
              <HomeButton prefix="issue" id={issue.id} />
              <RunMenu item={{ ...itemOf(issue), title: titleOf(issue) }} />
            </>
          }
        />
      }
    >
      <TemplateSlot template="issues.detail" inputs={{ issue: id }} place="page" bare />
    </Page>
  )
}
