import { AsyncContent, ListSkeleton } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import type { AsyncResult, Atom } from "effect/reactivity"
import type { ReactNode } from "react"
import type { ConnectionStatus } from "../plugin/index.ts"
import { ConnectionPanel, type ConnectionPanelProps } from "./ConnectionPanel.tsx"
import { SdkMessages } from "./messages.ts"
import { useLoadable, useRun } from "./query.ts"

type Change<W> = Atom.Writable<AsyncResult.AsyncResult<unknown, unknown>, W>

export interface ConnectionSetupProps<Status extends ConnectionStatus>
  extends Pick<ConnectionPanelProps, "service" | "onSignIn" | "signingIn" | "tokenHelp"> {
  readonly connection: Atom.Atom<AsyncResult.AsyncResult<Status, unknown>>
  readonly connectWithToken: Change<{ readonly payload: { readonly token: string } }>
  readonly disconnect: Change<{ readonly payload: undefined }>
  /** While the person signs in on the service: a code to type there. */
  readonly signInStep?: (status: Status) => ReactNode
}

/** The page where a connector is connected: only how to sign in is its own. */
export const ConnectionSetup = <Status extends ConnectionStatus>({
  connection,
  connectWithToken,
  disconnect,
  signInStep,
  ...panel
}: ConnectionSetupProps<Status>) => {
  const t = useT(SdkMessages)
  const { state, retry } = useLoadable(connection)
  const withToken = useRun(connectWithToken)
  const leave = useRun(disconnect)
  return (
    <AsyncContent
      state={state}
      skeleton={<ListSkeleton rows={1} />}
      errorTitle={t("connectionUnreadable")}
      onRetry={retry}
    >
      {(status) => (
        <ConnectionPanel
          {...panel}
          status={status}
          signInStep={signInStep?.(status)}
          onToken={async (token) => (await withToken.run({ payload: { token } })) !== null}
          onDisconnect={async () => void (await leave.run({ payload: undefined }))}
        />
      )}
    </AsyncContent>
  )
}
