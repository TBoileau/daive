import { SourcesFreshness, TemplateSlot, useLoadable, useRun } from "@daive/sdk/web"
import { Page, PageHeader } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { useState } from "react"
import { IssuesMessages } from "../shared/messages.ts"
import { client, issuesAtom } from "./client.ts"
import { NewIssueButton, NewIssueDialog } from "./NewIssueDialog.tsx"

export const IssuesPage = () => {
  const t = useT(IssuesMessages)
  const { value } = useLoadable(issuesAtom)
  const refresh = useRun(client.mutation("RefreshIssues"))
  const [creating, setCreating] = useState(false)
  return (
    <Page
      header={
        <PageHeader
          title={t("issues")}
          documentTitle={t("issues")}
          actions={
            <>
              <SourcesFreshness
                sources={value?.sources ?? []}
                pending={refresh.pending}
                onRefresh={() => void refresh.run({ payload: undefined })}
              />
              <NewIssueButton onClick={() => setCreating(true)} />
            </>
          }
        />
      }
    >
      <TemplateSlot template="issues.list" place="page" bare />
      {creating ? <NewIssueDialog onClose={() => setCreating(false)} /> : null}
    </Page>
  )
}
