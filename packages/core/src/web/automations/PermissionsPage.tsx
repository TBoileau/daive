import { useLoadable, useRun } from "@daive/sdk/web"
import {
  AsyncContent,
  EmptyState,
  List,
  ListSkeleton,
  Page,
  PageHeader,
  Row,
  Section,
  SegmentedControl,
} from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { ShieldCheck } from "lucide-react"
import type { OfferedAction } from "../../shared/automations.ts"
import { AutomationsMessages } from "../../shared/automationsMessages.ts"
import { actionsAtom, client } from "./client.ts"

/** What agents and scripts may do without asking me. */
export const PermissionsPage = () => {
  const t = useT(AutomationsMessages)
  const { state, retry } = useLoadable(actionsAtom)
  return (
    <Page
      header={
        <PageHeader
          title={t("permissions")}
          documentTitle={t("permissions")}
          description={t("permissionsHint")}
        />
      }
    >
      <AsyncContent
        state={state}
        skeleton={<ListSkeleton />}
        errorTitle={t("permissionsUnreadable")}
        onRetry={retry}
        isEmpty={(actions) => actions.length === 0}
        empty={
          <EmptyState icon={ShieldCheck} title={t("noAction")} description={t("noActionHint")} />
        }
      >
        {(actions) => (
          <div className="flex flex-col gap-8">
            {(["write", "read"] as const).map((effect) => (
              <Section key={effect} title={t(effect === "write" ? "writes" : "reads")}>
                <ActionsList actions={actions.filter((action) => action.effect === effect)} />
              </Section>
            ))}
          </div>
        )}
      </AsyncContent>
    </Page>
  )
}

const ActionsList = ({ actions }: { readonly actions: ReadonlyArray<OfferedAction> }) => {
  const t = useT(AutomationsMessages)
  const text = useText()
  const set = useRun(client.mutation("SetPermission"))
  return (
    <List
      aria-label={t("permissions")}
      items={actions}
      getKey={({ id }) => id}
      renderRow={({ id, title, permission }) => (
        <Row
          title={text(title)}
          meta={<span className="font-mono text-mono">{id}</span>}
          controls={
            <SegmentedControl
              aria-label={text(title)}
              value={permission}
              onChange={(next) => void set.run({ payload: { action: id, permission: next } })}
              options={[
                { value: "allow", label: t("allowed") },
                { value: "ask", label: t("asked") },
                { value: "deny", label: t("denied") },
              ]}
            />
          }
        />
      )}
    />
  )
}
