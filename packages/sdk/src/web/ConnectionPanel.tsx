import { Button, Card, ConfirmDialog, Field, Form, Input, Section, StatusBadge } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { CircleCheck, CircleDashed } from "lucide-react"
import { type ReactNode, useState } from "react"
import type { ConnectionStatus } from "../plugin/index.ts"
import { SdkMessages } from "./messages.ts"

export interface ConnectionPanelProps {
  /** As people call it: "Linear". */
  readonly service: string
  readonly status: ConnectionStatus
  readonly onSignIn: () => void
  readonly signingIn: boolean
  /** While the person signs in on the service: a code to type there. */
  readonly signInStep?: ReactNode
  /** Resolves to whether the service took it. */
  readonly onToken: (token: string) => Promise<boolean>
  /** Where a token is made, and what it must allow. */
  readonly tokenHelp: ReactNode
  readonly onDisconnect: () => Promise<void>
}

/** How a connector is connected, the same for every service. */
export const ConnectionPanel = ({
  service,
  status: { account, canSignIn },
  onSignIn,
  signingIn,
  signInStep,
  onToken,
  tokenHelp,
  onDisconnect,
}: ConnectionPanelProps) => {
  const t = useT(SdkMessages)
  const [asking, setAsking] = useState(false)
  if (account !== null) {
    return (
      <Section title={t("connection")}>
        <Card>
          <div className="flex flex-wrap items-center gap-3">
            <StatusBadge
              tone="success"
              icon={CircleCheck}
              label={t("connectedAs", { name: account.name })}
            />
            <span className="text-body text-secondary">{account.space}</span>
            <Button className="ml-auto" size="sm" onClick={() => setAsking(true)}>
              {t("disconnect")}
            </Button>
          </div>
          <ConfirmDialog
            open={asking}
            onOpenChange={setAsking}
            title={t("disconnectTitle", { service })}
            confirmLabel={t("disconnect")}
            body={t("disconnectBody")}
            onConfirm={onDisconnect}
          />
        </Card>
      </Section>
    )
  }
  return (
    <Section title={t("connection")} description={t("connectHint", { service })}>
      <Card>
        <div className="flex flex-col gap-5">
          <div className="flex flex-wrap items-center gap-3">
            <StatusBadge tone="neutral" icon={CircleDashed} label={t("notConnected")} />
            <Button
              className="ml-auto"
              variant="primary"
              pending={signingIn}
              disabledReason={canSignIn ? undefined : t("noApp", { service })}
              onClick={onSignIn}
            >
              {t("signIn", { service })}
            </Button>
          </div>
          {signInStep}
          <TokenForm onToken={onToken} help={tokenHelp} />
        </div>
      </Card>
    </Section>
  )
}

const TokenForm = ({
  onToken,
  help,
}: {
  readonly onToken: ConnectionPanelProps["onToken"]
  readonly help: ReactNode
}) => {
  const t = useT(SdkMessages)
  const [token, setToken] = useState("")
  const [pending, setPending] = useState(false)
  const submit = async () => {
    if (token.trim() === "") return
    setPending(true)
    if (await onToken(token.trim())) setToken("")
    setPending(false)
  }
  return (
    <Form onSubmit={submit} width="full" aria-label={t("orToken")}>
      <Field
        label={t("orToken")}
        help={
          <>
            {help} {t("keptWhere")}
          </>
        }
      >
        {(ids) => (
          <div className="flex gap-2">
            <Input
              id={ids.id}
              aria-describedby={ids.describedBy}
              type="password"
              autoComplete="off"
              placeholder={t("tokenPlaceholder")}
              value={token}
              onChange={(event) => setToken(event.target.value)}
            />
            <Button type="submit" pending={pending} disabled={token.trim() === ""}>
              {t("connect")}
            </Button>
          </div>
        )}
      </Field>
    </Form>
  )
}
