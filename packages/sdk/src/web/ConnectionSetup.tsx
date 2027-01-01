import { AsyncContent, ListSkeleton } from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import type { SetupProps } from "../contracts/ui/index.ts"
import { type AnyPlugin, callbackOf } from "../plugin/index.ts"
import { ConnectionPanel } from "./ConnectionPanel.tsx"
import type { ConnectorAtoms, ConnectorLook } from "./connector.ts"
import { SdkMessages } from "./messages.ts"
import { useLoadable, useRun } from "./query.ts"

export interface ConnectionSetupProps extends SetupProps, Omit<ConnectorLook, "catalogs"> {
  readonly connector: AnyPlugin
  readonly atoms: ConnectorAtoms
}

/** In the settings of a connector: how it is connected, wired to its server side. */
export const ConnectionSetup = ({
  connector,
  atoms,
  values,
  appPage,
  appHelp,
  tokenPage,
  tokenHelp,
  ...panel
}: ConnectionSetupProps) => {
  const t = useT(SdkMessages)
  const text = useText()
  const { state, retry } = useLoadable(atoms.connection)
  const start = useRun(atoms.startSignIn)
  const withToken = useRun(atoms.connectWithToken)
  const leave = useRun(atoms.disconnect)
  const port = Number(location.port)
  const callback = callbackOf(connector.id, port)
  const site = String(values.url)
  const signIn = async () => {
    const page = await start.run({ payload: { port } })
    if (page !== null && page.value !== null) location.assign(page.value)
  }
  return (
    <AsyncContent
      state={state}
      skeleton={<ListSkeleton rows={2} />}
      errorTitle={t("connectionUnreadable")}
      onRetry={retry}
    >
      {(status) => (
        <ConnectionPanel
          {...panel}
          service={text(connector.name)}
          status={status}
          callback={callback}
          appHref={appPage(site, callback)}
          appHelp={text(appHelp)}
          tokenHref={tokenPage(site)}
          tokenHelp={text(tokenHelp)}
          onSignIn={signIn}
          signingIn={start.pending}
          onToken={async (token) => (await withToken.run({ payload: { token } })) !== null}
          onDisconnect={async () => void (await leave.run({ payload: undefined }))}
        />
      )}
    </AsyncContent>
  )
}
