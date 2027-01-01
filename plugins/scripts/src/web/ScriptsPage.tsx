import { RunnablesPage, useLoadable, useRun } from "@daive/sdk/web"
import { useT } from "@daive/ui/i18n/react"
import { SquareTerminal } from "lucide-react"
import { ScriptsMessages } from "../shared/messages.ts"
import { NEW_HREF, SCRIPT, scriptHref } from "../shared/script.ts"
import { client, scriptsAtom } from "./client.ts"

export const ScriptsPage = () => {
  const t = useT(ScriptsMessages)
  const { run } = useRun(client.mutation("SaveScript"))
  return (
    <RunnablesPage
      kind={SCRIPT}
      icon={SquareTerminal}
      words={{
        ...{ title: t("scripts"), one: t("script"), hint: t("hint"), add: t("add") },
        ...{ none: t("none"), noneHint: t("noneHint"), unreadable: t("unreadable") },
      }}
      files={useLoadable(scriptsAtom)}
      hrefOf={scriptHref}
      newHref={NEW_HREF}
      onOffer={({ id, version, ...script }, offered) =>
        void run({ payload: { id, was: version, script: { ...script, offered } } })
      }
    />
  )
}
