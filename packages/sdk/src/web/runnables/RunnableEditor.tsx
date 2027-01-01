import {
  Badge,
  Banner,
  Button,
  ButtonColorPicker,
  Combobox,
  DataList,
  Field,
  FormActionBar,
  FormSection,
  GroupLabel,
  IconPicker,
  Input,
  type LucideIcon,
  Page,
  PageHeader,
  SegmentedControl,
  Switch,
  schemaIsWhole,
} from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { CircleDot, LogIn, LogOut, Play, Puzzle, Tag, Wrench } from "lucide-react"
import { type ReactNode, useState } from "react"
import { type RunnableFile, type RunnableHead, TOOL_NAME } from "../../work/index.ts"
import { slugOf } from "../../work/words.ts"
import { NameField } from "../NameField.tsx"
import { navigate } from "../navigation.ts"
import { useLoadable } from "../query.ts"
import { RemoveButton } from "../RemoveButton.tsx"
import { useDraft } from "../useDraft.ts"
import { abilitiesAtom, storesAtom } from "../work/client.ts"
import { FieldsEditor } from "../work/FieldsEditor.tsx"
import { WorkList } from "../work/WorkList.tsx"
import { RunnableIcon } from "./look.tsx"
import { RunnableMessages } from "./messages.ts"
import { useStart } from "./useStart.tsx"

/** What its editor changes: its head, what it runs, and what its kind adds. */
export type Written = RunnableHead & { readonly source: string }

export interface RunnableEditorProps<A extends Written> {
  readonly kind: string
  readonly icon: LucideIcon
  readonly words: {
    readonly list: string
    readonly one: string
    readonly add: string
    readonly create: string
  }
  readonly listHref: string
  readonly hrefOf: (id: string) => string
  /** `null` for a new one. */
  readonly saved: (A & Pick<RunnableFile, "id" | "file" | "version" | "neverAlone" | "tool">) | null
  /** What a new one starts with: it has every field. */
  readonly initial: A
  /** Gives its id, or `null` when it was refused. */
  readonly save: {
    readonly pending: boolean
    readonly run: (id: string | null, was: string | null, value: A) => Promise<string | null>
  }
  readonly remove: (id: string) => Promise<boolean>
  /** Why it cannot be saved yet. */
  readonly missing?: (value: A) => string | undefined
  /** What it runs, and what is of its kind alone: `FormSection variant="step"`. */
  readonly children: (draft: {
    readonly value: A
    readonly change: (next: Partial<A>) => void
    /** Saves what changed. Whether what is saved is then what is shown. */
    readonly save: () => Promise<boolean>
    /** The names of what it must be started from, or `null`. */
    readonly items: string | null
  }) => ReactNode
  /** More of what it may do. */
  readonly abilities?: (value: A, change: (next: Partial<A>) => void) => ReactNode
}

/** Writes something that runs: what it is, what it works on, takes and gives, and what it may do. */
export const RunnableEditor = <A extends Written>({
  kind,
  icon,
  words,
  listHref,
  hrefOf,
  saved,
  initial,
  save,
  remove,
  missing,
  children,
  abilities,
}: RunnableEditorProps<A>) => {
  const t = useT(RunnableMessages)
  const text = useText()
  const draft = useDraft<A, string | null>(
    saved === null ? initial : pick(saved, initial),
    saved?.version ?? null,
  )
  const [unread, setUnread] = useState<ReadonlyArray<string>>([])
  const { from, start, launcher } = useStart(kind)
  const value: A = draft.value
  const change = (next: Partial<A>) => draft.change({ ...value, ...next })
  const common = change as (next: Partial<Written>) => void
  const { name, tool, inputs, outputs } = value

  const disabledReason =
    name.trim() === ""
      ? t("needsName")
      : unread.length > 0 || !schemaIsWhole(inputs) || !schemaIsWhole(outputs)
        ? t("needsFields")
        : tool !== null && !TOOL_NAME.test(tool.name)
          ? t("needsTool")
          : missing?.(value)
  const onSave = async () => {
    if (disabledReason !== undefined || save.pending) return false
    if (saved !== null && !draft.dirty) return true
    const id = await save.run(saved?.id ?? null, draft.on, value)
    if (id === null) return false
    if (saved === null) navigate(hrefOf(id))
    else draft.settle(value)
    return true
  }
  const items = saved === null ? null : from(saved)
  return (
    <Page
      header={
        <PageHeader
          size="detail"
          breadcrumb={[{ label: words.list, href: listHref }]}
          leading={<RunnableIcon {...value} fallback={icon} label={words.one} size={36} />}
          title={name || (saved?.name ?? words.add)}
          documentTitle={saved?.name ?? words.add}
          status={tool === null ? undefined : <Badge tone="info">{t("tool")}</Badge>}
          actions={
            saved === null ? undefined : (
              <>
                <RemoveButton
                  label={t("remove")}
                  title={t("removeTitle", { name: saved.name })}
                  body={t("removeBody")}
                  confirmLabel={t("remove")}
                  onRemove={async () => {
                    if (await remove(saved.id)) navigate(listHref)
                  }}
                />
                <Button
                  variant="primary"
                  icon={Play}
                  disabledReason={
                    items !== null
                      ? t("startedFrom", { items })
                      : draft.dirty
                        ? t("saveFirst")
                        : undefined
                  }
                  onClick={() => start(saved)}
                >
                  {t("run")}
                </Button>
              </>
            )
          }
        />
      }
      aside={
        saved === null ? undefined : (
          <div className="flex flex-col gap-4">
            <GroupLabel>{t("runs")}</GroupLabel>
            <WorkList of={{ runnable: { kind, id: saved.id } }} aria-label={t("runs")} />
            <DataList
              layout="stacked"
              items={[{ key: t("file"), value: saved.file, mono: true }]}
            />
          </div>
        )
      }
    >
      <div className="flex min-w-0 flex-col gap-5">
        {saved?.neverAlone ? <Banner tone="warning">{text(saved.neverAlone)}</Banner> : null}
        <FormSection id="identity" variant="step" icon={Tag} title={t("identity")}>
          <Field label={t("name")} required>
            {({ id }) => (
              <Input
                id={id}
                value={name}
                onChange={({ target }) => common({ name: target.value })}
              />
            )}
          </Field>
          <Field label={t("descriptionField")} help={t("descriptionHint")}>
            {({ id, describedBy }) => (
              <Input
                id={id}
                aria-describedby={describedBy}
                value={value.description}
                onChange={({ target }) => common({ description: target.value })}
              />
            )}
          </Field>
          <div className="flex flex-wrap gap-6">
            <Field label={t("icon")}>
              {({ id, labelId }) => (
                <IconPicker
                  id={id}
                  aria-labelledby={labelId}
                  value={value.icon}
                  onChange={(next) => common({ icon: next })}
                />
              )}
            </Field>
            <Field label={t("color")}>
              {({ id, labelId }) => (
                <ButtonColorPicker
                  id={id}
                  aria-labelledby={labelId}
                  value={value.tint}
                  onChange={(tint) => common({ tint })}
                />
              )}
            </Field>
          </div>
        </FormSection>
        {children({ value, change, save: onSave, items: from(value) })}
        <WorksOn value={value} change={common} />
        {(["inputs", "outputs"] as const).map((side) => (
          <FormSection
            key={side}
            id={side}
            variant="step"
            optional
            icon={side === "inputs" ? LogIn : LogOut}
            title={t(side)}
            description={t(`${side}Hint`)}
          >
            <FieldsEditor
              aria-label={t(side)}
              fields={value[side]}
              onChange={(fields) => common({ [side]: fields })}
              onUnread={(is) =>
                setUnread((now) => [...now.filter((one) => one !== side), ...(is ? [side] : [])])
              }
            />
          </FormSection>
        ))}
        <FormSection id="abilities" variant="step" optional icon={Puzzle} title={t("mayDo")}>
          <ActionsField value={value.actions} onChange={(actions) => common({ actions })} />
          {abilities?.(value, change)}
        </FormSection>
        <ToolSection value={value} change={common} saved={saved} />
      </div>
      <FormActionBar
        width="full"
        dirty={draft.dirty || unread.length > 0}
        saveLabel={saved === null ? words.create : undefined}
        pending={save.pending}
        disabledReason={disabledReason}
        onSave={() => void onSave()}
        onDiscard={draft.discard}
      />
      {launcher}
    </Page>
  )
}

/** Of `from`, what `shape` has: the rest is read, not written. */
const pick = <A extends object>(from: A, shape: A) =>
  Object.fromEntries(Object.keys(shape).map((key) => [key, from[key as keyof A]])) as A

interface PartProps {
  readonly value: Written
  readonly change: (next: Partial<Written>) => void
}

const WorksOn = ({ value, change }: PartProps) => {
  const t = useT(RunnableMessages)
  const text = useText()
  const { value: stores = [] } = useLoadable(storesAtom)
  return (
    <FormSection
      id="on"
      variant="step"
      optional
      icon={CircleDot}
      title={t("worksOn")}
      description={t("worksOnHint")}
    >
      <Combobox
        multiple
        aria-label={t("worksOn")}
        placeholder={value.on.length === 0 ? t("worksOnNothing") : t("pickStores")}
        value={value.on}
        options={stores.map(({ id, name }) => ({ value: id, label: text(name) }))}
        onChange={(on) => change({ on })}
      />
      {value.on.length === 0 ? null : (
        <Switch
          checked={value.offered}
          label={t("offered")}
          description={t("offeredHint")}
          onChange={(offered) => change({ offered })}
        />
      )}
    </FormSection>
  )
}

const ActionsField = ({
  value,
  onChange,
}: {
  readonly value: ReadonlyArray<string>
  readonly onChange: (actions: ReadonlyArray<string>) => void
}) => {
  const t = useT(RunnableMessages)
  const text = useText()
  const { value: known } = useLoadable(abilitiesAtom)
  return (
    <Field label={t("actions")} help={t("actionsHint")}>
      {({ id, describedBy }) => (
        <Combobox
          multiple
          id={id}
          aria-describedby={describedBy}
          placeholder={t("pickActions")}
          value={value}
          options={(known?.actions ?? []).map((one) => ({
            value: one.id,
            label: text(one.title),
            meta: text(one.plugin),
            keywords: [one.id],
          }))}
          onChange={onChange}
        />
      )}
    </Field>
  )
}

/** `Label an issue` is `label_an_issue`. */
const toolNameOf = (name: string) =>
  slugOf(name)
    .replaceAll("-", "_")
    .replace(/^[^a-z]+/, "")
    .slice(0, 40)

const ToolSection = ({
  value,
  change,
  saved,
}: PartProps & {
  readonly saved: Pick<RunnableFile, "neverAlone" | "tool"> | null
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
    <FormSection
      id="tool"
      variant="step"
      optional
      icon={Wrench}
      title={t("asTool")}
      description={t("asToolHint")}
    >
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
    </FormSection>
  )
}
