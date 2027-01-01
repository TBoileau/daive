import { useLoadable } from "@daive/sdk/web"
import {
  AsyncContent,
  Banner,
  EmptyState,
  List,
  ListSkeleton,
  Page,
  PageHeader,
  Row,
} from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { Bot, ScrollText } from "lucide-react"
import type { AutomationKind } from "../../shared/automations.ts"
import { AutomationsMessages } from "../../shared/automationsMessages.ts"
import { automationHref, automationsAtom } from "./client.ts"
import { TriggerBadge } from "./look.tsx"

const KINDS = {
  agent: { icon: Bot, title: "agents", hint: "agentsHint", none: "noAgent", how: "noAgentHint" },
  script: {
    icon: ScrollText,
    title: "scripts",
    hint: "scriptsHint",
    none: "noScript",
    how: "noScriptHint",
  },
} as const

export const AgentsPage = () => <AutomationsPage kind="agent" />
export const ScriptsPage = () => <AutomationsPage kind="script" />

/** The agents of the project, or its scripts. */
const AutomationsPage = ({ kind }: { readonly kind: AutomationKind }) => {
  const t = useT(AutomationsMessages)
  const text = useText()
  const { state, retry } = useLoadable(automationsAtom)
  const { icon, title, hint, none, how } = KINDS[kind]
  return (
    <Page header={<PageHeader title={t(title)} documentTitle={t(title)} description={t(hint)} />}>
      <AsyncContent
        state={state}
        skeleton={<ListSkeleton />}
        errorTitle={t("unreadable")}
        onRetry={retry}
      >
        {({ automations, problems }) => {
          const shown = automations.filter((one) => one.kind === kind)
          return (
            <>
              {problems.map(({ file, problem }) => (
                <Banner key={file} tone="danger">
                  {t("fileProblem", { file, reason: problem })}
                </Banner>
              ))}
              {shown.length === 0 ? (
                <EmptyState icon={icon} title={t(none)} description={t(how)} titleAs="h2" />
              ) : (
                <List
                  aria-label={t(title)}
                  items={shown}
                  getKey={({ id }) => id}
                  renderRow={({ name, description, on, trigger }) => (
                    <Row
                      href={automationHref(kind, name)}
                      title={name}
                      badges={<TriggerBadge trigger={trigger} />}
                      meta={description === "" ? text({ literal: on ?? "" }) : description}
                    />
                  )}
                />
              )}
            </>
          )
        }}
      </AsyncContent>
    </Page>
  )
}
