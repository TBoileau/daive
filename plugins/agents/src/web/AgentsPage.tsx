import { RunnablesPage, useLoadable, useRun } from "@daive/sdk/web"
import { useT } from "@daive/ui/i18n/react"
import { Bot } from "lucide-react"
import { AGENT, agentHref, NEW_HREF } from "../shared/agent.ts"
import { AgentsMessages } from "../shared/messages.ts"
import { agentsAtom, client } from "./client.ts"

export const AgentsPage = () => {
  const t = useT(AgentsMessages)
  const { run } = useRun(client.mutation("SaveAgent"))
  return (
    <RunnablesPage
      kind={AGENT}
      icon={Bot}
      words={{
        ...{ title: t("agents"), one: t("agent"), hint: t("hint"), add: t("add") },
        ...{ none: t("none"), noneHint: t("noneHint"), unreadable: t("unreadable") },
      }}
      files={useLoadable(agentsAtom)}
      hrefOf={agentHref}
      newHref={NEW_HREF}
      more={({ model }) => model}
      onOffer={({ id, version, ...agent }, offered) =>
        void run({ payload: { id, was: version, agent: { ...agent, offered } } })
      }
    />
  )
}
