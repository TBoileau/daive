import type { useDraft } from "@daive/sdk/web"
import {
  GuidedForm,
  runnablesAtom,
  storesAtom,
  useDrawnFields,
  useLoadable,
  workspacesAtom,
} from "@daive/sdk/web"
import type { RunPlace } from "@daive/sdk/work"
import {
  Combobox,
  ConditionEditor,
  EventPicker,
  Field,
  Input,
  PreviewCard,
  RadioGroup,
  Select,
  Step,
  Steps,
} from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { conditionIsWhole } from "@daive/ui/model"
import { Filter, FolderGit2, Play, Radio, Tag, Webhook } from "lucide-react"
import { CUSTOM, type EventType, type Hook, needsWorkspace } from "../../shared/automations.ts"
import { AutomationsMessages } from "../../shared/automationsMessages.ts"
import { useApp } from "../shell/app.ts"
import { eventsAtom } from "./client.ts"
import { HookInputs } from "./HookInputs.tsx"
import { useKindLook } from "./look.tsx"

/** A list whose options cannot be empty: no workspace and no place is called that. */
const BY_RULE = "*"
const PLACES = ["folder", "isolated", "branch", "none"] as const
const NO_FIELD: EventType["fields"] = []

/** What a hook listens to, what it starts, and where: a step for each. */
export const HookForm = ({
  draft,
  isNew = false,
  file,
  pending,
  onSave,
}: {
  readonly draft: Pick<
    ReturnType<typeof useDraft<Hook, unknown>>,
    "value" | "dirty" | "change" | "discard"
  >
  readonly isNew?: boolean
  /** Where it is kept, once it is. */
  readonly file?: string
  readonly pending: boolean
  readonly onSave: () => void
}) => {
  const t = useT(AutomationsMessages)
  const text = useText()
  const lookOf = useKindLook()
  const { value: known } = useLoadable(eventsAtom)
  const { value: runnables } = useLoadable(runnablesAtom)
  const { value: work } = useLoadable(workspacesAtom)
  const { value: stores } = useLoadable(storesAtom)
  const hook = draft.value
  const change = (next: Partial<Hook>) => draft.change({ ...hook, ...next })
  const type = known?.types.find((one) => one.type === hook.event)
  const fields = useDrawnFields(type?.fields ?? NO_FIELD)
  const store = stores?.find(({ id }) => id === type?.store)
  const runnable = runnables?.runnables.find(
    ({ kind, id }) => kind === hook.start.kind && id === hook.start.id,
  )
  const groups = useEventGroups(known?.types ?? [])
  const isWhole = hook.conditions.every(conditionIsWhole)
  const isLost = type !== undefined && needsWorkspace(hook, type.store)
  const disabledReason =
    hook.name.trim() === ""
      ? t("needsName")
      : hook.event === ""
        ? t("needsEvent")
        : hook.start.id === ""
          ? t("needsStart")
          : isWhole
            ? undefined
            : t("needsConditions")
  const eventName = type === undefined ? hook.event : text(type.title)
  const conditions =
    hook.conditions.length === 0
      ? t("everyTime")
      : t("countConditions", { count: hook.conditions.length })
  const workspace =
    hook.workspace === null
      ? t("byRule")
      : (work?.workspaces.find(({ id }) => id === hook.workspace)?.name ?? hook.workspace)
  const place = hook.place === null ? t("placeByStore") : t(`place_${hook.place}`)
  const started = runnable?.name ?? hook.start.id
  return (
    <GuidedForm
      isNew={isNew}
      createLabel={t("create")}
      closeHref="/automations/hooks"
      dirty={draft.dirty}
      pending={pending}
      disabledReason={disabledReason}
      onSave={onSave}
      onDiscard={draft.discard}
      aside={
        <PreviewCard title={t("willHappen")} icon={Webhook}>
          <Steps>
            <Step number={1} title={t("when")} muted={hook.event === ""}>
              {eventName || t("needsEvent")}
            </Step>
            <Step number={2} title={t("onlyIf")} muted={hook.conditions.length === 0}>
              {conditions}
            </Step>
            <Step number={3} title={t("whatStarts")} muted={hook.start.id === ""}>
              {started || t("needsStart")}
              {runnable === undefined ? null : ` · ${lookOf(runnable.kind).name}`}
            </Step>
            <Step number={4} title={t("where")} muted={hook.place === null}>
              {workspace}. {place}.
            </Step>
          </Steps>
          {file === undefined ? null : (
            <p className="mt-3 break-all border-t border-subtle pt-3 font-mono text-mono-sm text-tertiary">
              {file}
            </p>
          )}
        </PreviewCard>
      }
      steps={[
        {
          id: "event",
          title: t("stepEvent"),
          description: t("stepEventHint"),
          summary: [hook.name, eventName, conditions].filter(Boolean).join(" · "),
          sections: [
            {
              id: "name",
              icon: Tag,
              title: t("name"),
              description: t("hookNameHint"),
              status: hook.name.trim() === "" ? "pending" : "done",
              children: (
                <Field label={t("name")} required>
                  {({ id }) => (
                    <Input
                      id={id}
                      autoFocus={isNew}
                      value={hook.name}
                      placeholder={t("hookNameExample")}
                      onChange={(event) => change({ name: event.target.value })}
                    />
                  )}
                </Field>
              ),
            },
            {
              id: "event",
              icon: Radio,
              title: t("when"),
              description: t("whenHint"),
              status: hook.event === "" ? "pending" : "done",
              children: (
                <EventPicker
                  single
                  aria-label={t("when")}
                  loading={known === undefined}
                  groups={groups}
                  selected={hook.event === "" ? [] : [hook.event]}
                  // The conditions are on the fields of the event before.
                  onChange={([event = ""]) => change({ event, conditions: [] })}
                />
              ),
            },
            ...(type === undefined || fields.length === 0
              ? []
              : [
                  {
                    id: "conditions",
                    icon: Filter,
                    title: t("onlyIf"),
                    description: t("onlyIfHint"),
                    optional: true,
                    status: !isWhole
                      ? { issues: 1 }
                      : hook.conditions.length === 0
                        ? ("empty" as const)
                        : ("done" as const),
                    children: (
                      <ConditionEditor
                        aria-label={t("onlyIf")}
                        fields={fields}
                        conditions={hook.conditions}
                        empty={t("everyTime")}
                        onChange={(conditions) => change({ conditions })}
                      />
                    ),
                  },
                ]),
          ],
        },
        {
          id: "start",
          title: t("stepStart"),
          summary: started,
          sections: [
            {
              id: "start",
              icon: Play,
              title: t("whatStarts"),
              description: t("whatStartsHint"),
              status: hook.start.id === "" ? "pending" : "done",
              children: (
                <>
                  <Combobox
                    aria-label={t("whatStarts")}
                    placeholder={t("pickStart")}
                    value={
                      hook.start.id === "" ? null : JSON.stringify([hook.start.kind, hook.start.id])
                    }
                    options={(runnables?.runnables ?? []).map((one) => ({
                      value: JSON.stringify([one.kind, one.id]),
                      label: one.name,
                      description: one.description,
                      group: lookOf(one.kind).name,
                      icon: lookOf(one.kind).icon,
                      disabledReason:
                        one.neverAlone !== null
                          ? text(one.neverAlone)
                          : store !== undefined && one.on.length > 0 && !one.on.includes(store.id)
                            ? t("worksNotOn", { item: text(store.one) })
                            : undefined,
                    }))}
                    onChange={(key) => {
                      if (key === null) return
                      const [kind, id] = JSON.parse(key) as [string, string]
                      change({ start: { kind, id, inputs: {} } })
                    }}
                  />
                  {runnable === undefined || runnable.inputs.length === 0 ? null : (
                    <HookInputs
                      fields={runnable.inputs}
                      type={type}
                      values={hook.start.inputs}
                      onChange={(inputs) => change({ start: { ...hook.start, inputs } })}
                    />
                  )}
                </>
              ),
            },
          ],
        },
        {
          id: "where",
          title: t("where"),
          summary: `${workspace}. ${place}.`,
          sections: [
            {
              id: "where",
              icon: FolderGit2,
              title: t("where"),
              description: t("whereHint"),
              optional: true,
              status: isLost
                ? { issues: 1 }
                : hook.workspace === null && hook.place === null
                  ? "empty"
                  : "done",
              children: (
                <>
                  <Field
                    label={t("workspace")}
                    help={t(
                      type?.store === null && hook.workspace === null
                        ? "emptyFolder"
                        : "hookWorkspaceHint",
                    )}
                    error={isLost ? t("needsWorkspace") : undefined}
                  >
                    {({ id, describedBy }) => (
                      <Select
                        id={id}
                        className="w-full"
                        aria-describedby={describedBy}
                        value={hook.workspace ?? BY_RULE}
                        options={[
                          { value: BY_RULE, label: t("byRule") },
                          ...(work?.workspaces ?? []).map((one) => ({
                            value: one.id,
                            label: one.name,
                            description: one.path,
                          })),
                        ]}
                        onChange={(next) => change({ workspace: next === BY_RULE ? null : next })}
                      />
                    )}
                  </Field>
                  <Field label={t("place")} help={t("placeHint")}>
                    {() => (
                      <RadioGroup<RunPlace | typeof BY_RULE>
                        variant="cards"
                        columns={2}
                        aria-label={t("place")}
                        value={hook.place ?? BY_RULE}
                        options={[
                          { value: BY_RULE, label: t("placeByStore") },
                          ...PLACES.map((value) => ({ value, label: t(`place_${value}`) })),
                        ]}
                        onChange={(next) => change({ place: next === BY_RULE ? null : next })}
                      />
                    )}
                  </Field>
                </>
              ),
            },
          ],
        },
        { id: "review", title: t("stepReview"), description: t("stepReviewHint") },
      ]}
    />
  )
}

/** The kinds of event, under the plugin that says them. */
const useEventGroups = (types: ReadonlyArray<EventType>) => {
  const t = useT(AutomationsMessages)
  const text = useText()
  const { names, icons } = useApp()
  const plugins = [...new Set(types.map(({ type }) => type.slice(0, type.indexOf("."))))]
  return plugins.map((plugin) => ({
    id: plugin,
    label: plugin === CUSTOM ? t("myEvents") : text(names.get(plugin) ?? { literal: plugin }),
    icon: icons.get(plugin),
    kinds: types
      .filter(({ type }) => type.startsWith(`${plugin}.`))
      .map(({ type, title, fields }) => ({
        value: type,
        label: text(title),
        fields: fields.map((field) => ({ name: text(field.label), type: field.type })),
      })),
  }))
}
