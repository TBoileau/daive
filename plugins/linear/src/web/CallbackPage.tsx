import { navigate, useRun, useSearch } from "@daive/sdk/web"
import { Button, DaiveLoader, EmptyState } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { useEffect, useRef, useState } from "react"
import { LinearMessages } from "../shared/messages.ts"
import { client } from "./client.ts"

const PLUGIN = "/settings/plugins/linear"

/** Where Linear sends me back: it hands what came in the address to the server side, once. */
export const CallbackPage = () => {
  const t = useT(LinearMessages)
  const query = useSearch()
  const finish = useRun(client.mutation("FinishSignIn"))
  const [failed, setFailed] = useState(false)
  const handed = useRef(false)
  const code = query.get("code")
  const state = query.get("state")
  useEffect(() => {
    // The code is good once: a second effect must not spend it.
    if (handed.current) return
    handed.current = true
    if (code === null || state === null) return setFailed(true)
    void finish.run({ payload: { code, state } }).then((done) => {
      if (done === null) setFailed(true)
      else navigate(PLUGIN, { replace: true })
    })
  })
  return failed ? (
    <EmptyState
      titleAs="h1"
      title={t("signInFailed")}
      description={query.get("error_description") ?? query.get("error")}
      primary={<Button href={PLUGIN}>{t("backToPlugin")}</Button>}
    />
  ) : (
    <EmptyState titleAs="h1" icon={DaiveLoader} title={t("signingIn")} />
  )
}
