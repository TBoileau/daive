import { FileProblems, useLoadable, useRun } from "@daive/sdk/web"
import {
  AsyncContent,
  Button,
  EmptyState,
  KindIcon,
  List,
  ListSkeleton,
  Page,
  PageHeader,
  RelativeTime,
  Row,
  Switch,
  Tagline,
} from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { Plus, Webhook } from "lucide-react"
import { hookHref, NEW_HOOK } from "../../shared/automations.ts"
import { AutomationsMessages } from "../../shared/automationsMessages.ts"
import { client, eventsAtom, hooksAtom, runsAtom } from "./client.ts"
import { ListeningBadge } from "./look.tsx"
import { useRunnableName } from "./useRunnableName.ts"

/** What starts by itself, and on what. */
export const HooksPage = () => {
  const t = useT(AutomationsMessages)
  const text = useText()
  const { state, retry } = useLoadable(hooksAtom)
  const { value: known } = useLoadable(eventsAtom)
  const { value: runs = [] } = useLoadable(runsAtom)
  const nameOf = useRunnableName()
  const turnOff = useRun(client.mutation("TurnHookOff"))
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
              renderRow={({ id, name, event, conditions, start, listening, problem }) => {
                const type = known?.types.find((one) => one.type === event)
                const last = runs.find(({ by }) => by.type === "hook" && by.id === id)
                return (
                  <Row
                    href={hookHref(id)}
                    leading={<KindIcon icon={Webhook} tint="violet" size={28} label={t("hook")} />}
                    title={name}
                    badges={<ListeningBadge listening={listening} />}
                    meta={
                      <span className="flex min-w-0 items-center gap-4">
                        <Part name={t("when")}>
                          {type === undefined ? event : text(type.title)}
                        </Part>
                        {conditions.length === 0 ? null : (
                          <Part name={t("onlyIf")}>
                            {t("countConditions", { count: conditions.length })}
                          </Part>
                        )}
                        <Part name={t("whatStarts")}>{nameOf(start)}</Part>
                      </span>
                    }
                    details={
                      problem === null ? undefined : (
                        <span className="text-danger">{text(problem)}</span>
                      )
                    }
                    trailing={last === undefined ? undefined : <RelativeTime at={last.startedAt} />}
                    // Its page shows all it would do: it is turned on there.
                    controls={
                      listening === "on" ? (
                        <Switch
                          checked
                          label={t("turnOnNamed", { name })}
                          labelHidden
                          onChange={() => void turnOff.run({ payload: { id } })}
                        />
                      ) : undefined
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

const Part = ({ name, children }: { readonly name: string; readonly children: string }) => (
  <span className="flex min-w-0 items-center gap-1.5">
    <span className="text-caption text-tertiary">{name}</span>
    <Tagline>{children}</Tagline>
  </span>
)
