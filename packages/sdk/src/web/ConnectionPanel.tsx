import {
  Banner,
  Button,
  Card,
  ConfirmDialog,
  CopyChip,
  Disclosure,
  Field,
  Form,
  Input,
  Section,
  SegmentedControl,
  StatusBadge,
  Step,
  Steps,
} from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { CircleCheck, ExternalLink, KeyRound, LogIn } from "lucide-react"
import { type ReactNode, useState } from "react"
import type { IconComponent } from "../contracts/ui/index.ts"
import type { Account, ConnectionStatus } from "../plugin/index.ts"
import { SdkMessages } from "./messages.ts"

export interface ConnectionPanelProps {
  /** As people call it: "Linear". */
  readonly service: string
  readonly icon: IconComponent
  readonly status: ConnectionStatus
  /** The fields of the app it signs in with. */
  readonly app: ReactNode
  readonly appHref: string
  /** What the app must be. */
  readonly appHelp: string
  readonly callback: string
  readonly onSignIn: () => void
  readonly signingIn: boolean
  /** Resolves to whether the service took it. */
  readonly onToken: (token: string) => Promise<boolean>
  readonly tokenHref: string
  /** What the token must allow. */
  readonly tokenHelp: string
  readonly onDisconnect: () => Promise<void>
}

/** How a connector is connected, the same for every service. */
export const ConnectionPanel = (props: ConnectionPanelProps) => {
  const t = useT(SdkMessages)
  const {
    service,
    status: { account },
  } = props
  const [way, setWay] = useState<"app" | "token">("app")
  if (account !== null) {
    return (
      <Section title={t("connection")}>
        <Connected {...props} account={account} />
      </Section>
    )
  }
  return (
    <Section title={t("connection")} description={t("connectHint", { service })}>
      <Card
        header={
          <SegmentedControl
            aria-label={t("how")}
            value={way}
            onChange={setWay}
            options={[
              { value: "app", label: t("withApp"), icon: LogIn },
              { value: "token", label: t("withToken"), icon: KeyRound },
            ]}
          />
        }
      >
        {way === "app" ? <WithApp {...props} /> : <WithToken {...props} />}
      </Card>
    </Section>
  )
}

const Connected = ({
  service,
  icon: Icon,
  account,
  app,
  onDisconnect,
}: ConnectionPanelProps & { readonly account: Account }) => {
  const t = useT(SdkMessages)
  const [asking, setAsking] = useState(false)
  return (
    <Card>
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-subtle bg-sunken">
          <Icon aria-hidden className="size-5" />
        </span>
        <div className="flex min-w-0 flex-col">
          <span className="truncate text-body font-medium text-primary">{account.name}</span>
          <span className="truncate text-small text-secondary">{account.space ?? service}</span>
        </div>
        <StatusBadge tone="success" icon={CircleCheck} label={t("connected")} />
        <Button className="ml-auto" size="sm" onClick={() => setAsking(true)}>
          {t("disconnect")}
        </Button>
      </div>
      <Disclosure className="mt-3" title={t("appUsed")}>
        {app}
      </Disclosure>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={t("disconnectTitle", { service })}
        confirmLabel={t("disconnect")}
        body={t("disconnectBody")}
        onConfirm={onDisconnect}
      />
    </Card>
  )
}

const WithApp = ({
  service,
  status: { canSignIn, waiting, problem },
  app,
  appHref,
  appHelp,
  callback,
  onSignIn,
  signingIn,
}: ConnectionPanelProps) => {
  const t = useT(SdkMessages)
  const text = useText()
  return (
    <Steps>
      <Step number={1} title={t("createApp", { service })}>
        <div className="flex flex-col gap-3 pb-2">
          <p>{appHelp}</p>
          <div className="flex flex-wrap items-center gap-3">
            <Button size="sm" href={appHref} target="_blank" iconEnd={ExternalLink}>
              {t("openApp", { service })}
            </Button>
            <span className="flex min-w-0 items-center gap-2">
              {t("callback")}
              <CopyChip value={callback} label={t("copyCallback")} />
            </span>
          </div>
        </div>
      </Step>
      <Step number={2} title={t("fillApp")}>
        <div className="pt-2 pb-2">{app}</div>
      </Step>
      <Step number={3} title={t("signInStep")} muted={!canSignIn}>
        <div className="flex flex-col items-start gap-3">
          <p>{t("signInHint", { service })}</p>
          {waiting === null ? (
            <Button
              variant="primary"
              pending={signingIn}
              disabledReason={canSignIn ? undefined : t("needsApp")}
              onClick={onSignIn}
            >
              {t("signIn", { service })}
            </Button>
          ) : (
            <div className="flex w-full flex-wrap items-center gap-3 rounded-lg bg-sunken p-4">
              <p className="text-body text-secondary">{t("enterCode", { service })}</p>
              <CopyChip value={waiting.code} label={t("copyCode")} />
              <Button className="ml-auto" href={waiting.url} target="_blank" iconEnd={ExternalLink}>
                {t("enterIt")}
              </Button>
            </div>
          )}
          {problem === null ? null : <Banner tone="danger">{text(problem)}</Banner>}
        </div>
      </Step>
    </Steps>
  )
}

const WithToken = ({ service, onToken, tokenHref, tokenHelp }: ConnectionPanelProps) => {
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
    <Form onSubmit={submit} width="full" aria-label={t("withToken")}>
      <Field label={t("token")} help={`${tokenHelp} ${t("keptWhere")}`}>
        {(ids) => (
          <div className="flex flex-wrap gap-2">
            <Input
              id={ids.id}
              aria-describedby={ids.describedBy}
              className="min-w-48 flex-1"
              type="password"
              autoComplete="off"
              placeholder={t("tokenPlaceholder")}
              value={token}
              onChange={(event) => setToken(event.target.value)}
            />
            <Button href={tokenHref} target="_blank" iconEnd={ExternalLink}>
              {t("makeToken", { service })}
            </Button>
            <Button
              type="submit"
              variant="primary"
              pending={pending}
              disabled={token.trim() === ""}
            >
              {t("connect")}
            </Button>
          </div>
        )}
      </Field>
    </Form>
  )
}
