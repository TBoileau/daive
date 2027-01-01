import type { PageProps } from "@daive/sdk/contracts/ui"
import { navigate, RemoveButton, useDraft, useLoadable, useRun } from "@daive/sdk/web"
import {
  AsyncContent,
  Banner,
  DataList,
  EmptyState,
  GroupLabel,
  ListSkeleton,
  Page,
  PageHeader,
  Section,
  Switch,
} from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { Webhook } from "lucide-react"
import { type Hook, hookHref, type ListedHook } from "../../shared/automations.ts"
import { AutomationsMessages } from "../../shared/automationsMessages.ts"
import { client, hooksAtom, runsAtom } from "./client.ts"
import { HookForm } from "./HookForm.tsx"
import { ListeningBadge } from "./look.tsx"
import { RunsList } from "./RunsPage.tsx"

const EMPTY: Hook = {
  ...{ name: "", event: "", conditions: [], workspace: null, place: null },
  start: { kind: "", id: "", inputs: {} },
}

/** A hook made here. It listens once I turn it on. */
export const NewHookPage = () => {
  const t = useT(AutomationsMessages)
  const draft = useDraft(EMPTY, null)
  const save = useRun(client.mutation("SaveHook"))
  return (
    <Page
      header={
        <PageHeader
          size="detail"
          breadcrumb={[{ label: t("hooks"), href: "/automations/hooks" }]}
          title={t("newHook")}
          documentTitle={t("newHook")}
          description={t("newHookHint")}
        />
      }
    >
      <HookForm
        draft={draft}
        pending={save.pending}
        onSave={async () => {
          const done = await save.run({ payload: { id: null, was: null, hook: draft.value } })
          if (done !== null) navigate(hookHref(done.value))
        }}
      />
    </Page>
  )
}

/** A hook: what it listens to, what it starts, and whether it does. */
export const HookPage = ({ params }: PageProps) => {
  const t = useT(AutomationsMessages)
  const { state, retry } = useLoadable(hooksAtom)
  return (
    <AsyncContent
      state={state}
      skeleton={<ListSkeleton />}
      errorTitle={t("hooksUnreadable")}
      onRetry={retry}
    >
      {({ hooks }) => {
        const hook = hooks.find(({ id }) => id === params.id)
        return hook === undefined ? (
          <EmptyState icon={Webhook} title={t("unknownHook")} />
        ) : (
          <Shown key={hook.id} hook={hook} />
        )
      }}
    </AsyncContent>
  )
}

const Shown = ({ hook: listed }: { readonly hook: ListedHook }) => {
  const t = useT(AutomationsMessages)
  const text = useText()
  const { id, file, version, digest, listening, problem, ...hook } = listed
  const draft = useDraft<Hook, string>(hook, version)
  const save = useRun(client.mutation("SaveHook"))
  const turnOn = useRun(client.mutation("TurnHookOn"))
  const turnOff = useRun(client.mutation("TurnHookOff"))
  const remove = useRun(client.mutation("RemoveHook"))
  const { value: runs = [] } = useLoadable(runsAtom)
  const mine = runs.filter(({ by }) => by.type === "hook" && by.id === id)
  return (
    <Page
      header={
        <PageHeader
          size="detail"
          breadcrumb={[{ label: t("hooks"), href: "/automations/hooks" }]}
          title={hook.name}
          documentTitle={hook.name}
          status={<ListeningBadge listening={listening} />}
          actions={
            <RemoveButton
              label={t("removeHook")}
              title={t("removeTitle", { name: hook.name })}
              body={t("removeHookBody")}
              confirmLabel={t("remove")}
              onRemove={async () => {
                if ((await remove.run({ payload: { id } })) !== null) navigate("/automations/hooks")
              }}
            />
          }
        />
      }
      asideFirst
      aside={
        <div className="flex flex-col gap-4">
          <Switch
            checked={listening === "on"}
            pending={turnOn.pending || turnOff.pending}
            label={t("turnOnLabel")}
            description={t("turnOnHint")}
            disabledReason={
              listening === "on"
                ? undefined
                : problem !== null
                  ? text(problem)
                  : draft.dirty
                    ? t("saveFirst")
                    : undefined
            }
            onChange={(on) =>
              void (on ? turnOn.run({ payload: { id, digest } }) : turnOff.run({ payload: { id } }))
            }
          />
          <GroupLabel>{t("details")}</GroupLabel>
          <DataList layout="stacked" items={[{ key: t("file"), value: file, mono: true }]} />
        </div>
      }
    >
      {problem === null ? null : <Banner tone="danger">{text(problem)}</Banner>}
      {listening === "changed" && problem === null ? (
        <Banner tone="warning">{t("changedHint")}</Banner>
      ) : null}
      <HookForm
        draft={draft}
        pending={save.pending}
        onSave={async () => {
          const written = draft.value
          const done = await save.run({ payload: { id, was: draft.on, hook: written } })
          if (done !== null) draft.settle(written)
        }}
      />
      <Section title={t("lastRuns")} count={mine.length}>
        {mine.length === 0 ? (
          <p className="text-body text-tertiary">{t("startedNothing")}</p>
        ) : (
          <RunsList runs={mine} />
        )}
      </Section>
    </Page>
  )
}
