import { ConnectionPanel, SdkMessages, useLoadable, useRun } from "@daive/sdk/web"
import { AsyncContent, Banner, Button, CopyChip, ListSkeleton } from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { ExternalLink } from "lucide-react"
import { GitHubMessages } from "../shared/messages.ts"
import { client } from "./client.ts"

const connectionAtom = client.query("ReadConnection", undefined)

export const GitHubSetup = () => {
  const t = useT(GitHubMessages)
  const words = useT(SdkMessages)
  const text = useText()
  const { state, retry } = useLoadable(connectionAtom)
  const start = useRun(client.mutation("StartSignIn"))
  const withToken = useRun(client.mutation("ConnectWithToken"))
  const disconnect = useRun(client.mutation("Disconnect"))
  return (
    <AsyncContent
      state={state}
      skeleton={<ListSkeleton rows={1} />}
      errorTitle={words("connectionUnreadable")}
      onRetry={retry}
    >
      {({ waiting, problem, ...status }) => (
        <ConnectionPanel
          service={t("github")}
          status={status}
          onSignIn={() => void start.run({ payload: undefined })}
          signingIn={start.pending}
          signInStep={
            waiting !== null ? (
              <div className="flex flex-wrap items-center gap-3 rounded-lg bg-sunken p-4">
                <p className="text-body text-secondary">{t("enterCode")}</p>
                <CopyChip value={waiting.code} label={t("copyCode")} />
                <Button
                  className="ml-auto"
                  href={waiting.url}
                  target="_blank"
                  iconEnd={ExternalLink}
                >
                  {t("openGitHub")}
                </Button>
              </div>
            ) : problem !== null ? (
              <Banner tone="danger">{text(problem)}</Banner>
            ) : null
          }
          onToken={async (token) => (await withToken.run({ payload: { token } })) !== null}
          tokenHelp={t("tokenHelp")}
          onDisconnect={async () => {
            await disconnect.run({ payload: undefined })
          }}
        />
      )}
    </AsyncContent>
  )
}
