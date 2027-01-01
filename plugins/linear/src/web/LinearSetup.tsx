import { ConnectionSetup, useRun } from "@daive/sdk/web"
import { useT } from "@daive/ui/i18n/react"
import { LinearMessages } from "../shared/messages.ts"
import { client } from "./client.ts"

const connectionAtom = client.query("ReadConnection", undefined)

export const LinearSetup = () => {
  const t = useT(LinearMessages)
  const start = useRun(client.mutation("StartSignIn"))
  const signIn = async () => {
    const page = await start.run({ payload: { port: Number(location.port) } })
    if (page !== null) location.assign(page.value)
  }
  return (
    <ConnectionSetup
      service={t("linear")}
      connection={connectionAtom}
      connectWithToken={client.mutation("ConnectWithToken")}
      disconnect={client.mutation("Disconnect")}
      tokenHelp={t("tokenHelp")}
      onSignIn={signIn}
      signingIn={start.pending}
    />
  )
}
