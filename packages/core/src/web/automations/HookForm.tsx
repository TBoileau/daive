import type { useDraft } from "@daive/sdk/web"
import {
  runnablesAtom,
  storesAtom,
  useDrawnFields,
  useLoadable,
  workspacesAtom,
} from "@daive/sdk/web"
import type { RunPlace } from "@daive/sdk/work"
import {
  ConditionEditor,
  EventPicker,
  Field,
  FormActionBar,
  Input,
  Section,
  Select,
} from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { conditionIsWhole } from "@daive/ui/model"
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

/** What a hook listens to, what it starts, and where. */
export const HookForm = ({
  draft,
  pending,
  onSave,
}: {
  readonly draft: Pick<
    ReturnType<typeof useDraft<Hook, unknown>>,
    "value" | "dirty" | "change" | "discard"
  >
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
  const disabledReason =
    hook.name.trim() === ""
      ? t("needsName")
      : hook.event === ""
        ? t("needsEvent")
        : hook.start.id === ""
          ? t("needsStart")
          : hook.conditions.every(conditionIsWhole)
            ? undefined
            : t("needsConditions")
  return (
    <>
      <Field label={t("name")}>
        {({ id }) => (
          <Input
            id={id}
            className="max-w-md"
            value={hook.name}
            placeholder={t("hookNameExample")}
            onChange={(event) => change({ name: event.target.value })}
          />
        )}
      </Field>
      <Section title={t("when")} description={t("whenHint")}>
        <EventPicker
          single
          aria-label={t("when")}
          loading={known === undefined}
          groups={groups}
          selected={hook.event === "" ? [] : [hook.event]}
          // The conditions are on the fields of the event before.
          onChange={([event = ""]) => change({ event, conditions: [] })}
        />
      </Section>
      {type === undefined || fields.length === 0 ? null : (
        <Section title={t("onlyIf")} description={t("onlyIfHint")}>
          <ConditionEditor
            aria-label={t("onlyIf")}
            fields={fields}
            conditions={hook.conditions}
            empty={t("everyTime")}
            onChange={(conditions) => change({ conditions })}
          />
        </Section>
      )}
      <Section title={t("whatStarts")}>
        <Select
          aria-label={t("whatStarts")}
          className="max-w-md"
          placeholder={t("pickStart")}
          value={hook.start.id === "" ? "" : JSON.stringify([hook.start.kind, hook.start.id])}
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
      </Section>
      <Section title={t("where")}>
        <div className="grid gap-4 @md:grid-cols-2">
          <Field
            label={t("workspace")}
            help={t(
              type?.store === null && hook.workspace === null ? "emptyFolder" : "hookWorkspaceHint",
            )}
            error={
              type !== undefined && needsWorkspace(hook, type.store)
                ? t("needsWorkspace")
                : undefined
            }
          >
            {({ id, describedBy }) => (
              <Select
                id={id}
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
            {({ id, describedBy }) => (
              <Select<RunPlace | typeof BY_RULE>
                id={id}
                aria-describedby={describedBy}
                value={hook.place ?? BY_RULE}
                options={[
                  { value: BY_RULE, label: t("placeByStore") },
                  ...PLACES.map((value) => ({ value, label: t(`place_${value}`) })),
                ]}
                onChange={(next) => change({ place: next === BY_RULE ? null : next })}
              />
            )}
          </Field>
        </div>
      </Section>
      <FormActionBar
        width="full"
        dirty={draft.dirty}
        pending={pending}
        disabledReason={disabledReason}
        onSave={onSave}
        onDiscard={draft.discard}
      />
    </>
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
