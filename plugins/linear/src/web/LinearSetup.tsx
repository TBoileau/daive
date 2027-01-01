import { ConnectionPanel, SdkMessages, useLoadable, useRun } from "@daive/sdk/web"
import { AsyncContent, ListSkeleton } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { LinearMessages } from "../shared/messages.ts"
import { client } from "./client.ts"

const connectionAtom = client.query("ReadConnection", undefined)

export const LinearSetup = () => {
  const t = useT(LinearMessages)
  const words = useT(SdkMessages)
  const { state, retry } = useLoadable(connectionAtom)
  const start = useRun(client.mutation("StartSignIn"))
  const withToken = useRun(client.mutation("ConnectWithToken"))
  const disconnect = useRun(client.mutation("Disconnect"))
  const signIn = async () => {
    const page = await start.run({ payload: { port: Number(location.port) } })
    if (page !== null) location.assign(page.value)
  }
  return (
    <AsyncContent
      state={state}
      skeleton={<ListSkeleton rows={1} />}
      errorTitle={words("connectionUnreadable")}
      onRetry={retry}
    >
      {(status) => (
        <ConnectionPanel
          service={t("linear")}
          status={status}
          onSignIn={signIn}
          signingIn={start.pending}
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
