import { SourcesFreshness, TemplateSlot, useLoadable, useRun } from "@daive/sdk/web"
import { Button, Page, PageHeader } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { Plus } from "lucide-react"
import { useState } from "react"
import { PullRequestsMessages } from "../shared/messages.ts"
import { client, pullsAtom } from "./client.ts"
import { NewPullRequestDialog } from "./NewPullRequestDialog.tsx"

export const PullRequestsPage = () => {
  const t = useT(PullRequestsMessages)
  const [creating, setCreating] = useState(false)
  const { value } = useLoadable(pullsAtom)
  const refresh = useRun(client.mutation("RefreshPullRequests"))
  const sources = value?.sources ?? []
  return (
    <Page
      header={
        <PageHeader
          title={t("pullRequests")}
          documentTitle={t("pullRequests")}
          actions={
            <>
              <SourcesFreshness
                sources={sources}
                pending={refresh.pending}
                onRefresh={() => void refresh.run({ payload: undefined })}
              />
              {sources.length === 0 ? null : (
                <Button variant="primary" icon={Plus} onClick={() => setCreating(true)}>
                  {t("newPull")}
                </Button>
              )}
            </>
          }
        />
      }
    >
      <TemplateSlot template="pull-requests.list" place="page" bare />
      {creating ? <NewPullRequestDialog onClose={() => setCreating(false)} /> : null}
    </Page>
  )
}
