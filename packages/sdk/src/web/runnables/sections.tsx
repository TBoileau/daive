import {
  actionIconOf,
  Badge,
  Button,
  ButtonColorPicker,
  Field,
  type FormSectionStatus,
  IconPicker,
  Input,
  SegmentedControl,
  Switch,
  schemaIsWhole,
  type WizardSection,
} from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { CircleDot, LogIn, LogOut, Play, Puzzle, SwatchBook, Tag, Wrench } from "lucide-react"
import { TOOL_NAME } from "../../work/index.ts"
import { slugOf } from "../../work/words.ts"
import { ChoiceList } from "../ChoiceList.tsx"
import { NameField } from "../NameField.tsx"
import { useLoadable } from "../query.ts"
import { abilitiesAtom, storesAtom } from "../work/client.ts"
import { FieldsEditor } from "../work/FieldsEditor.tsx"
import { RunnableMessages } from "./messages.ts"
import type { RunnableEditor, Side, Written } from "./useRunnableEditor.tsx"

export type RunnableSections = Readonly<
  Record<"identity" | "look" | "on" | "inputs" | "outputs" | "actions" | "tool", WizardSection>
>

const statusOf = (isFilled: boolean): FormSectionStatus => (isFilled ? "done" : "empty")

/** What is said of anything that runs, a card for each: its page puts them in its own order. */
export const useRunnableSections = <A extends Written>(
  editor: RunnableEditor<A>,
): RunnableSections => {
  const t = useT(RunnableMessages)
  const { value } = editor
  const change = editor.change as (next: Partial<Written>) => void
  const sideOf = (side: Side): WizardSection => ({
    id: side,
    icon: side === "inputs" ? LogIn : LogOut,
    title: t(side),
    description: t(`${side}Hint`),
    optional: true,
    status:
      editor.unread.includes(side) || !schemaIsWhole(value[side])
        ? { issues: 1 }
        : statusOf(value[side].length > 0),
    children: (
      <FieldsEditor
        key={editor.discards}
        aria-label={t(side)}
        fields={value[side]}
        onChange={(fields) => change({ [side]: fields })}
        onUnread={(is) => editor.setUnread(side, is)}
      />
    ),
  })
  const parts = { value, change }
  return {
    identity: {
      id: "identity",
      icon: Tag,
      title: t("identity"),
      description: t("identityHint"),
      status: value.name.trim() === "" ? "pending" : "done",
      children: <IdentityFields {...parts} isNew={editor.saved === null} />,
    },
    look: {
      id: "look",
      icon: SwatchBook,
      title: t("look"),
      description: t("lookHint"),
      optional: true,
      status: statusOf(value.icon !== null || value.tint !== null),
      children: <LookFields {...parts} />,
    },
    on: {
      id: "on",
      icon: CircleDot,
      title: t("worksOn"),
      description: t("worksOnHint"),
      optional: true,
      status: statusOf(value.on.length > 0),
      children: <WorksOnFields {...parts} />,
    },
    inputs: sideOf("inputs"),
    outputs: sideOf("outputs"),
    actions: {
      id: "actions",
      icon: Puzzle,
      title: t("actions"),
      description: t("actionsHint"),
      optional: true,
      status: statusOf(value.actions.length > 0),
      children: <ActionsFields {...parts} />,
    },
    tool: {
      id: "tool",
      icon: Wrench,
      title: t("asTool"),
      description: t("asToolHint"),
      optional: true,
      status:
        value.tool !== null && !TOOL_NAME.test(value.tool.name)
          ? { issues: 1 }
          : statusOf(value.tool !== null),
      children: <ToolFields {...parts} saved={editor.saved} />,
    },
  }
}

interface PartProps {
  readonly value: Written
  readonly change: (next: Partial<Written>) => void
}

const IdentityFields = ({ value, change, isNew }: PartProps & { readonly isNew: boolean }) => {
  const t = useT(RunnableMessages)
  return (
    <>
      <Field label={t("name")} required>
        {({ id }) => (
          <Input
            id={id}
            size="lg"
            autoFocus={isNew}
            value={value.name}
            placeholder={t("nameExample")}
            onChange={({ target }) => change({ name: target.value })}
          />
        )}
      </Field>
      <Field label={t("descriptionField")} help={t("descriptionHint")}>
        {({ id, describedBy }) => (
          <Input
            id={id}
            aria-describedby={describedBy}
            value={value.description}
            placeholder={t("descriptionExample")}
            onChange={({ target }) => change({ description: target.value })}
          />
        )}
      </Field>
    </>
  )
}

const LookFields = ({ value, change }: PartProps) => {
  const t = useT(RunnableMessages)
  return (
    <>
      {/* To look at: it starts nothing. */}
      <div
        inert
        className="flex items-center justify-between gap-4 rounded-xl border border-subtle border-dashed bg-sunken/40 px-4 py-5"
      >
        <span className="text-small text-tertiary">{t("preview")}</span>
        <Button
          variant="primary"
          fill={value.tint}
          icon={value.icon === null ? Play : actionIconOf(value.icon)}
        >
          {value.name || t("nameExample")}
        </Button>
      </div>
      <div className="flex flex-wrap gap-6">
        <Field label={t("icon")}>
          {({ id, labelId }) => (
            <IconPicker
              id={id}
              aria-labelledby={labelId}
              value={value.icon}
              onChange={(icon) => change({ icon })}
            />
          )}
        </Field>
        <Field label={t("color")}>
          {({ id, labelId }) => (
            <ButtonColorPicker
              id={id}
              aria-labelledby={labelId}
              value={value.tint}
              onChange={(tint) => change({ tint })}
            />
          )}
        </Field>
      </div>
    </>
  )
}

const WorksOnFields = ({ value, change }: PartProps) => {
  const t = useT(RunnableMessages)
  const text = useText()
  const { value: stores } = useLoadable(storesAtom)
  return (
    <>
      <ChoiceList
        aria-label={t("worksOn")}
        empty={t("noStore")}
        value={value.on}
        choices={stores?.map(({ id, name, one, icon }) => ({
          value: id,
          label: text(name),
          description: t("startedOn", { item: text(one) }),
          icon: actionIconOf(icon),
        }))}
        onChange={(on) => change({ on })}
      />
      {value.on.length === 0 ? (
        <p className="text-small text-tertiary">{t("worksOnNothing")}</p>
      ) : (
        <Switch
          checked={value.offered}
          label={t("offered")}
          description={t("offeredHint")}
          onChange={(offered) => change({ offered })}
        />
      )}
    </>
  )
}

const ActionsFields = ({ value, change }: PartProps) => {
  const t = useT(RunnableMessages)
  const text = useText()
  const { value: known } = useLoadable(abilitiesAtom)
  return (
    <ChoiceList
      aria-label={t("actions")}
      empty={t("noAction")}
      value={value.actions}
      choices={known?.actions.map(({ id, title, help, effect, plugin }) => ({
        value: id,
        label: text(title),
        description: help,
        group: text(plugin),
        badges: <EffectBadge effect={effect} />,
      }))}
      onChange={(actions) => change({ actions })}
    />
  )
}

/** Whether something is changed, and so asked first. */
export const EffectBadge = ({ effect }: { readonly effect: "read" | "write" }) => {
  const t = useT(RunnableMessages)
  return effect === "read" ? (
    <Badge>{t("reads")}</Badge>
  ) : (
    <Badge tone="warning">{t("asksMe")}</Badge>
  )
}

/** `Label an issue` is `label_an_issue`. */
const toolNameOf = (name: string) =>
  slugOf(name)
    .replaceAll("-", "_")
    .replace(/^[^a-z]+/, "")
    .slice(0, 40)

const ToolFields = ({
  value,
  change,
  saved,
}: PartProps & {
  readonly saved: RunnableEditor<Written>["saved"]
}) => {
  const t = useT(RunnableMessages)
  const { value: known } = useLoadable(abilitiesAtom)
  const { tool } = value
  // Offered under that name unless another has it too, which a pull may bring.
  const isTaken =
    tool !== null &&
    saved?.tool?.name === tool.name &&
    saved.neverAlone === null &&
    known?.actions.every(({ id }) => id !== `tool.${tool.name}`) === true
  return (
    <>
      <Switch
        checked={tool !== null}
        label={t("toolOn")}
        onChange={(on) =>
          change({ tool: on ? { name: toolNameOf(value.name), effect: "write" } : null })
        }
      />
      {tool === null ? null : (
        <>
          <NameField
            label={t("toolName")}
            pattern={TOOL_NAME}
            wrong={t("toolNameWrong")}
            value={tool.name}
            onChange={(name) => change({ tool: { ...tool, name } })}
          />
          <Field
            label={t("toolAsks")}
            help={t("toolAsksHint")}
            warning={
              isTaken
                ? t("toolTaken")
                : value.description === ""
                  ? t("toolWithoutDescription")
                  : undefined
            }
          >
            {() => (
              <SegmentedControl<"read" | "write">
                aria-label={t("toolAsks")}
                value={tool.effect}
                options={[
                  { value: "write", label: t("toolWrite") },
                  { value: "read", label: t("toolRead") },
                ]}
                onChange={(effect) => change({ tool: { ...tool, effect } })}
              />
            )}
          </Field>
        </>
      )}
    </>
  )
}
