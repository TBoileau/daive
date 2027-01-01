import { ConnectionSetup, useRun } from "@daive/sdk/web"
import { Banner, Button, CopyChip } from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { ExternalLink } from "lucide-react"
import { GitHubMessages } from "../shared/messages.ts"
import { client } from "./client.ts"

const connectionAtom = client.query("ReadConnection", undefined)

export const GitHubSetup = () => {
  const t = useT(GitHubMessages)
  const text = useText()
  const start = useRun(client.mutation("StartSignIn"))
  return (
    <ConnectionSetup
      service={t("github")}
      connection={connectionAtom}
      connectWithToken={client.mutation("ConnectWithToken")}
      disconnect={client.mutation("Disconnect")}
      tokenHelp={t("tokenHelp")}
      onSignIn={() => void start.run({ payload: undefined })}
      signingIn={start.pending}
      signInStep={({ waiting, problem }) =>
        waiting !== null ? (
          <div className="flex flex-wrap items-center gap-3 rounded-lg bg-sunken p-4">
            <p className="text-body text-secondary">{t("enterCode")}</p>
            <CopyChip value={waiting.code} label={t("copyCode")} />
            <Button className="ml-auto" href={waiting.url} target="_blank" iconEnd={ExternalLink}>
              {t("openGitHub")}
            </Button>
          </div>
        ) : problem !== null ? (
          <Banner tone="danger">{text(problem)}</Banner>
        ) : null
      }
    />
  )
}
