import { FileProblems, useLoadable } from "@daive/sdk/web"
import {
  AsyncContent,
  Button,
  EmptyState,
  List,
  ListSkeleton,
  Page,
  PageHeader,
  Row,
} from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { Plus, Webhook } from "lucide-react"
import { hookHref, NEW_HOOK } from "../../shared/automations.ts"
import { AutomationsMessages } from "../../shared/automationsMessages.ts"
import { eventsAtom, hooksAtom } from "./client.ts"
import { ListeningBadge } from "./look.tsx"
import { useRunnableName } from "./useRunnableName.ts"

/** What starts by itself, and on what. */
export const HooksPage = () => {
  const t = useT(AutomationsMessages)
  const text = useText()
  const { state, retry } = useLoadable(hooksAtom)
  const { value: known } = useLoadable(eventsAtom)
  const nameOf = useRunnableName()
  const add = (
    <Button variant="primary" icon={Plus} href={NEW_HOOK}>
      {t("newHook")}
    </Button>
  )
  return (
    <Page
      header={
        <PageHeader
          title={t("hooks")}
          documentTitle={t("hooks")}
          description={t("hooksHint")}
          actions={add}
        />
      }
    >
      <AsyncContent
        state={state}
        skeleton={<ListSkeleton />}
        errorTitle={t("hooksUnreadable")}
        onRetry={retry}
        isEmpty={({ hooks, problems }) => hooks.length + problems.length === 0}
        empty={
          <EmptyState
            icon={Webhook}
            title={t("noHook")}
            description={t("noHookHint")}
            primary={add}
          />
        }
      >
        {({ hooks, problems }) => (
          <div className="flex flex-col gap-4">
            <FileProblems problems={problems} />
            <List
              aria-label={t("hooks")}
              items={hooks}
              getKey={({ id }) => id}
              renderRow={({ id, name, event, start, listening, problem }) => {
                const type = known?.types.find((one) => one.type === event)
                return (
                  <Row
                    href={hookHref(id)}
                    leading={<Webhook aria-hidden className="size-4 text-tertiary" />}
                    title={name}
                    badges={<ListeningBadge listening={listening} />}
                    meta={[
                      type === undefined ? event : text(type.title),
                      t("startsIt", { name: nameOf(start) }),
                    ]}
                    details={
                      problem === null ? undefined : (
                        <span className="text-danger">{text(problem)}</span>
                      )
                    }
                  />
                )
              }}
            />
          </div>
        )}
      </AsyncContent>
    </Page>
  )
}
