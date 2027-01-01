import { Button, DaiveLoader, EmptyState } from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { useEffect, useRef, useState } from "react"
import type { AnyPlugin } from "../plugin/index.ts"
import { type ConnectorAtoms, connectorHref } from "./connector.ts"
import { SdkMessages } from "./messages.ts"
import { navigate, useSearch } from "./navigation.ts"
import { useRun } from "./query.ts"

/** Where a service sends me back: it hands what came in the address to the server side, once. */
export const SignInCallback = ({
  connector,
  atoms,
}: {
  readonly connector: AnyPlugin
  readonly atoms: ConnectorAtoms
}) => {
  const t = useT(SdkMessages)
  const service = useText()(connector.name)
  const query = useSearch()
  const finish = useRun(atoms.finishSignIn)
  const [failed, setFailed] = useState(false)
  const handed = useRef(false)
  const code = query.get("code")
  const state = query.get("state")
  const settings = connectorHref(connector.id)
  useEffect(() => {
    // The code is good once: a second effect must not spend it.
    if (handed.current) return
    handed.current = true
    if (code === null || state === null) return setFailed(true)
    void finish.run({ payload: { code, state } }).then((done) => {
      if (done === null) setFailed(true)
      else navigate(settings, { replace: true })
    })
  })
  return failed ? (
    <EmptyState
      titleAs="h1"
      title={t("signInFailed", { service })}
      description={query.get("error_description") ?? query.get("error")}
      primary={<Button href={settings}>{t("backToSettings")}</Button>}
    />
  ) : (
    <EmptyState titleAs="h1" icon={DaiveLoader} title={t("signingIn", { service })} />
  )
}
