import type { PageProps } from "@daive/sdk/contracts/ui"
import { HomeButton, SourceMark, TemplateSlot, useLoadable } from "@daive/sdk/web"
import { AsyncContent, Button, ListSkeleton, Page, PageHeader } from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { ExternalLink } from "lucide-react"
import { PullRequestsMessages } from "../shared/messages.ts"
import { titleOf } from "../shared/pullRequest.ts"
import { stageOf } from "../shared/rules.ts"
import { pullAtom } from "./client.ts"
import { StageBadge } from "./look.tsx"
import { PullButtons } from "./PullButtons.tsx"

/** What says which one it is, and what is done with it; the rest is a template. */
export const PullRequestPage = ({ params }: PageProps) => {
  const t = useT(PullRequestsMessages)
  const text = useText()
  const id = params.id ?? ""
  const { state, value, retry } = useLoadable(pullAtom(id))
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
  const { pull, source, stack } = value
  return (
    <Page
      header={
        <PageHeader
          size="detail"
          breadcrumb={[{ label: t("pullRequests"), href: "/pull-requests" }]}
          title={pull.title}
          documentTitle={titleOf(pull)}
          description={
            <span className="inline-flex items-center gap-1.5">
              <SourceMark source={pull.source} />
              {pull.key}, {t("into", { branch: pull.branch, base: pull.base })}
            </span>
          }
          status={<StageBadge stage={stageOf(pull, stack)} />}
          actions={
            <>
              <Button href={pull.url} target="_blank" iconEnd={ExternalLink}>
                {t("openIn", { source: text(source) })}
              </Button>
              <HomeButton prefix="pr" id={pull.id} />
              <PullButtons key={pull.id} pull={pull} all={stack} />
            </>
          }
        />
      }
    >
      <TemplateSlot template="pull-requests.detail" inputs={{ pull: id }} place="page" bare />
    </Page>
  )
}
