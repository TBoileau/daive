import type { PageProps } from "@daive/sdk/contracts/ui"
import {
  navigate,
  RemoveButton,
  RuleEditor,
  storesAtom,
  useDraft,
  useLoadable,
  useRun,
  workspacesAtom,
} from "@daive/sdk/web"
import { type RuleKindInfo, ruleIsWhole, type Workspace, type WorkspaceRule } from "@daive/sdk/work"
import {
  AsyncContent,
  actionIconOf,
  Button,
  Card,
  DataList,
  EmptyState,
  Field,
  FormActionBar,
  GroupLabel,
  IconButton,
  Input,
  ListSkeleton,
  Menu,
  Page,
  PageHeader,
  Section,
  Switch,
} from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { FolderX, Plus, Trash2 } from "lucide-react"
import { WorkMessages } from "../../shared/workMessages.ts"
import { runsAtom } from "../automations/client.ts"
import { RunsList } from "../automations/RunsPage.tsx"
import { sessionsAtom } from "../sessions/client.ts"
import { NewSession } from "../sessions/NewSession.tsx"
import { SessionRows } from "../sessions/SessionsPage.tsx"
import { client } from "./client.ts"
import { Missing } from "./WorkspacesPage.tsx"
import { Worktrees } from "./Worktrees.tsx"

/** The last ones: the others are in the page of the runs. */
const RUNS_SHOWN = 10

/** A folder I work in: what belongs to it, and what goes on there. */
export const WorkspacePage = ({ params }: PageProps) => {
  const t = useT(WorkMessages)
  const { state, retry } = useLoadable(workspacesAtom)
  return (
    <AsyncContent
      state={state}
      skeleton={<ListSkeleton />}
      errorTitle={t("workspacesUnreadable")}
      onRetry={retry}
    >
      {({ workspaces, ruleKinds }) => {
        const workspace = workspaces.find(({ id }) => id === params.id)
        return workspace === undefined ? (
          <EmptyState icon={FolderX} title={t("unknownWorkspace")} />
        ) : (
          <Shown key={workspace.id} workspace={workspace} kinds={ruleKinds} />
        )
      }}
    </AsyncContent>
  )
}

const Shown = ({
  workspace,
  kinds,
}: {
  readonly workspace: Workspace
  readonly kinds: ReadonlyArray<RuleKindInfo>
}) => {
  const t = useT(WorkMessages)
  const { id, name, rules, version, trusted, path, remote, kind, defaultBranch } = workspace
  const { value: sessions = [] } = useLoadable(sessionsAtom)
  const save = useRun(client.mutation("ChangeWorkspace"))
  const trust = useRun(client.mutation("TrustWorkspace"))
  const draft = useDraft({ name, rules }, version)
  const { value: runs = [] } = useLoadable(runsAtom)
  const ran = runs.filter((run) => run.workspace === id)
  const here = sessions.filter((one) => one.workspace === id)
  const isWhole = draft.value.rules.every((rule) =>
    ruleIsWhole(rule, rule.type === "kind" ? kinds.find((one) => one.id === rule.kind) : undefined),
  )
  return (
    <Page
      header={
        <PageHeader
          size="detail"
          breadcrumb={[{ label: t("workspaces"), href: "/workspaces" }]}
          title={name}
          documentTitle={name}
          status={<Missing workspace={workspace} />}
          actions={
            <>
              <RemoveWorkspace workspace={workspace} />
              <NewSession variant="primary" workspace={id} />
            </>
          }
        />
      }
      aside={
        <div className="flex flex-col gap-3">
          <GroupLabel>{t("details")}</GroupLabel>
          <DataList
            layout="stacked"
            items={[
              { key: t("folder"), value: path, mono: true },
              { key: t("kind"), value: t(kind === "repository" ? "repository" : "plainFolder") },
              ...(remote === null ? [] : [{ key: t("remote"), value: remote, mono: true }]),
              ...(defaultBranch === null
                ? []
                : [{ key: t("defaultBranch"), value: defaultBranch, mono: true }]),
            ]}
          />
          <Switch
            checked={trusted}
            pending={trust.pending}
            label={t("trust")}
            description={t("trustHint")}
            onChange={(next) => void trust.run({ payload: { id, trusted: next } })}
          />
        </div>
      }
    >
      <Section title={t("sessions")} count={here.length}>
        {here.length === 0 ? (
          <p className="text-body text-tertiary">{t("noSession")}</p>
        ) : (
          <SessionRows sessions={here} />
        )}
      </Section>
      {ran.length === 0 ? null : (
        <Section title={t("runs")} count={ran.length}>
          <RunsList runs={ran.slice(0, RUNS_SHOWN)} />
        </Section>
      )}
      {kind === "repository" ? <Worktrees workspace={id} /> : null}
      <Section
        title={t("rules")}
        count={draft.value.rules.length}
        description={t(remote === null ? "rulesHint" : "rulesRepository")}
        actions={
          <AddRule
            onAdd={(rule) => draft.change({ ...draft.value, rules: [...draft.value.rules, rule] })}
          />
        }
      >
        {draft.value.rules.length === 0 ? (
          <p className="text-body text-tertiary">{t("noRule")}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {draft.value.rules.map((rule, index) => (
              // A rule has no name of its own: its place is what tells it apart.
              <li key={index}>
                <Rule
                  rule={rule}
                  kinds={kinds}
                  onChange={(next) =>
                    draft.change({ ...draft.value, rules: draft.value.rules.with(index, next) })
                  }
                  onRemove={() =>
                    draft.change({
                      ...draft.value,
                      rules: draft.value.rules.toSpliced(index, 1),
                    })
                  }
                />
              </li>
            ))}
          </ul>
        )}
      </Section>
      <Field label={t("name")} help={t("nameHint")}>
        {({ id: field, describedBy }) => (
          <Input
            id={field}
            aria-describedby={describedBy}
            className="max-w-md"
            value={draft.value.name}
            onChange={(event) => draft.change({ ...draft.value, name: event.target.value })}
          />
        )}
      </Field>
      <FormActionBar
        width="full"
        dirty={draft.dirty}
        pending={save.pending}
        disabledReason={
          draft.value.name.trim() === ""
            ? t("needsName")
            : isWhole
              ? undefined
              : t("ruleUnfinished")
        }
        onSave={async () => {
          const written = draft.value
          const done = await save.run({ payload: { id, was: draft.on, ...written } })
          if (done !== null) draft.settle(written)
        }}
        onDiscard={draft.discard}
      />
    </Page>
  )
}

const Rule = ({
  rule,
  kinds,
  onChange,
  onRemove,
}: {
  readonly rule: WorkspaceRule
  readonly kinds: ReadonlyArray<RuleKindInfo>
  readonly onChange: (rule: WorkspaceRule) => void
  readonly onRemove: () => void
}) => {
  const t = useT(WorkMessages)
  const text = useText()
  const { value: stores = [] } = useLoadable(storesAtom)
  const store = stores.find(({ id }) => id === rule.store)
  const isGone =
    store === undefined || (rule.type === "kind" && !kinds.some(({ id }) => id === rule.kind))
  const Icon = actionIconOf(store?.icon)
  return (
    <Card>
      <div className="flex items-start gap-3">
        {store === undefined ? null : (
          <Icon aria-hidden className="mt-2 size-4 shrink-0 text-tertiary" />
        )}
        <div className="min-w-0 flex-1">
          <p className="mb-2 text-label text-primary">
            {store === undefined ? rule.store : text(store.name)}
          </p>
          {isGone ? (
            <p className="text-small text-warning">{t("ruleKindGone")}</p>
          ) : (
            <RuleEditor rule={rule} onChange={onChange} store={store} kinds={kinds} />
          )}
        </div>
        <IconButton icon={Trash2} size="sm" label={t("removeRule")} onClick={onRemove} />
      </div>
    </Card>
  )
}

/** A rule is on the items of a store: which one comes first. */
const AddRule = ({ onAdd }: { readonly onAdd: (rule: WorkspaceRule) => void }) => {
  const t = useT(WorkMessages)
  const text = useText()
  const { value: stores = [] } = useLoadable(storesAtom)
  return (
    <Menu
      align="end"
      aria-label={t("addRule")}
      trigger={
        <Button
          size="sm"
          icon={Plus}
          disabledReason={stores.length === 0 ? t("noStore") : undefined}
        >
          {t("addRule")}
        </Button>
      }
      items={stores.map(({ id, name, icon }) => ({
        key: id,
        label: text(name),
        icon: actionIconOf(icon),
        onSelect: () => onAdd({ type: "filter", store: id, conditions: [] }),
      }))}
    />
  )
}

const RemoveWorkspace = ({ workspace: { id, name } }: { readonly workspace: Workspace }) => {
  const t = useT(WorkMessages)
  const { run } = useRun(client.mutation("RemoveWorkspace"))
  return (
    <RemoveButton
      label={t("removeWorkspace")}
      title={t("removeWorkspaceTitle", { workspace: name })}
      body={t("removeWorkspaceBody")}
      confirmLabel={t("remove")}
      onRemove={async () => {
        if ((await run({ payload: { id } })) !== null) navigate("/workspaces")
      }}
    />
  )
}
