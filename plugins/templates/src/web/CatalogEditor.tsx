import { isOfDaive } from "@daive/sdk/plugin"
import {
  abilitiesAtom,
  ChoiceList,
  NameField,
  referenceKindsAtom,
  storesAtom,
  useDrawnFields,
  useLoadable,
  viewsAtom,
} from "@daive/sdk/web"
import { readSpaceView, type StoreInfo } from "@daive/sdk/work"
import {
  Button,
  Checkbox,
  ConditionEditor,
  Field,
  FormSection,
  IconButton,
  Input,
  ListField,
  NumberField,
  Select,
} from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { isFieldName } from "@daive/ui/model"
import { Database, MousePointerClick, Plus, Trash2, Variable } from "lucide-react"
import { type ReactNode, useState } from "react"
import {
  type AskedInput,
  type Catalog,
  type CatalogRead,
  MOST,
  renamedInput,
  renamedRead,
  TAKEN,
} from "../shared/catalog.ts"
import { TemplatesMessages } from "../shared/messages.ts"

const NO_STORE: ReadonlyArray<StoreInfo> = []
const NO_FIELDS: StoreInfo["fields"] = []
const KINDS = ["value", "reference", "view", "choice", "number", "text", "toggle"] as const
type Kind = AskedInput["kind"]

interface EditorProps {
  readonly catalog: Catalog
  readonly change: (next: Partial<Catalog>) => void
}

/** What a template of the catalog asks for, what it shows of the stores, and its buttons. */
export const CatalogEditor = (props: EditorProps) => {
  const t = useT(TemplatesMessages)
  return (
    <>
      <FormSection
        id="inputs"
        variant="step"
        icon={Variable}
        title={t("inputs")}
        description={t("inputsHint")}
      >
        <Inputs {...props} />
      </FormSection>
      <FormSection
        id="reads"
        variant="step"
        icon={Database}
        title={t("reads")}
        description={t("readsHint")}
      >
        <Reads {...props} />
      </FormSection>
      <FormSection
        id="actions"
        variant="step"
        icon={MousePointerClick}
        title={t("actions")}
        description={t("actionsHint")}
        optional
      >
        <Actions {...props} />
      </FormSection>
    </>
  )
}

/** A name that none of `taken` has: `issues`, `issues2`. */
const freeName = (name: string, taken: ReadonlyArray<string>) => {
  let free = name
  for (let n = 2; taken.includes(free); n++) free = `${name}${n}`
  return free
}

/**
 * The name of an input or of a read, which the others know it by. They follow it once it is a name
 * that none of them has, and never what is typed on the way.
 */
const OwnName = ({
  help,
  value,
  taken,
  onChange,
}: {
  readonly help: string
  readonly value: string
  readonly taken: ReadonlyArray<string>
  readonly onChange: (name: string) => void
}) => {
  const t = useT(TemplatesMessages)
  const [typed, setTyped] = useState<string | null>(null)
  const isFree = typed === null || !taken.includes(typed)
  return (
    <NameField
      label={t("nameInCode")}
      help={help}
      pattern={isFree ? IS_NAME : NEVER}
      wrong={isFree ? t("nameWrong") : t("nameTwice", { name: typed })}
      value={typed ?? value}
      onChange={(next) => {
        const isGood = isFieldName(next) && !taken.includes(next)
        setTyped(isGood ? null : next)
        if (isGood) onChange(next)
      }}
      onBlur={() => setTyped(null)}
    />
  )
}
const IS_NAME = { test: isFieldName }
const NEVER = { test: () => false }

/** One of several, in a frame of its own, with what takes it away. */
const Entry = ({
  label,
  onRemove,
  children,
}: {
  readonly label: string
  readonly onRemove: () => void
  readonly children: ReactNode
}) => (
  <li className="flex items-start gap-2 rounded-xl border border-subtle p-3">
    <div className="@container flex min-w-0 flex-1 flex-col gap-3">{children}</div>
    <IconButton icon={Trash2} size="sm" label={label} onClick={onRemove} />
  </li>
)
const Pair = ({ children }: { readonly children: ReactNode }) => (
  <div className="grid gap-3 @[420px]:grid-cols-2">{children}</div>
)

const Inputs = ({ catalog, change }: EditorProps) => {
  const t = useT(TemplatesMessages)
  const { inputs } = catalog
  const replace = (index: number, input: AskedInput) => {
    const before = inputs[index]
    const next = { ...catalog, inputs: inputs.map((one, at) => (at === index ? input : one)) }
    // What is shown with it still is.
    change(before === undefined ? next : renamedInput(next, before.name, input.name))
  }
  return (
    <div className="flex flex-col items-start gap-3">
      {inputs.length === 0 ? <p className="text-body text-tertiary">{t("noInputs")}</p> : null}
      <ul aria-label={t("inputs")} className="flex w-full flex-col gap-3 empty:hidden">
        {inputs.map((input, index) => (
          <Entry
            // Its name is being typed.
            key={index}
            label={t("removeOne", { name: input.label || input.name })}
            onRemove={() => change({ inputs: inputs.filter((_, at) => at !== index) })}
          >
            <InputFields
              input={input}
              taken={inputs.filter((_, at) => at !== index).map(({ name }) => name)}
              onChange={(next) => replace(index, next)}
            />
          </Entry>
        ))}
      </ul>
      <Button
        size="sm"
        icon={Plus}
        onClick={() => {
          const name = freeName(
            "input",
            inputs.map((one) => one.name),
          )
          change({ inputs: [...inputs, { name, label: "", kind: "text", initial: "" }] })
        }}
      >
        {t("addInput")}
      </Button>
    </div>
  )
}

/** The same input, of another kind: it keeps what it is called. */
const asKind = (
  { name, label, help }: AskedInput,
  kind: Kind,
  store: string,
  of: string,
): AskedInput => {
  const said = { name, label, ...(help === undefined ? {} : { help }) }
  switch (kind) {
    case "reference":
      return { ...said, kind, of }
    case "view":
      return { ...said, kind, store }
    case "value":
      return { ...said, kind, store, field: "" }
    case "toggle":
      return { ...said, kind, initial: false }
    case "number":
      return { ...said, kind, initial: 10, min: 0, max: 100 }
    case "text":
      return { ...said, kind, initial: "" }
    case "choice":
      return { ...said, kind, initial: "", options: [] }
  }
}

const InputFields = ({
  input,
  taken,
  onChange,
}: {
  readonly input: AskedInput
  readonly taken: ReadonlyArray<string>
  readonly onChange: (input: AskedInput) => void
}) => {
  const t = useT(TemplatesMessages)
  const text = useText()
  const { value: stores = NO_STORE } = useLoadable(storesAtom)
  const { value: kinds = [] } = useLoadable(referenceKindsAtom)
  const [first] = stores
  const fields =
    input.kind === "value" ? (stores.find(({ id }) => id === input.store)?.fields ?? []) : []
  return (
    <>
      <Pair>
        <Field label={t("label")} help={t("labelHint")}>
          {({ id, describedBy }) => (
            <Input
              id={id}
              aria-describedby={describedBy}
              value={input.label}
              onChange={({ target }) => onChange({ ...input, label: target.value })}
            />
          )}
        </Field>
        <OwnName
          help={t("nameInCodeHint", { name: input.name })}
          value={input.name}
          taken={taken}
          onChange={(name) => onChange({ ...input, name })}
        />
        <Field label={t("inputKind")}>
          {({ id }) => (
            <Select<Kind>
              id={id}
              value={input.kind}
              options={KINDS.map((value) => ({ value, label: t(`kind_${value}`) }))}
              onChange={(kind) =>
                onChange(
                  asKind(input, kind, first?.id ?? "", first?.prefix ?? kinds[0]?.prefix ?? ""),
                )
              }
            />
          )}
        </Field>
        {input.kind === "reference" ? (
          <Field label={t("ofWhat")}>
            {({ id }) => (
              <Select
                id={id}
                value={input.of}
                placeholder={input.of}
                options={kinds.map(({ prefix, name }) => ({ value: prefix, label: text(name) }))}
                onChange={(of) => onChange({ ...input, of })}
              />
            )}
          </Field>
        ) : null}
        {input.kind === "view" || input.kind === "value" ? (
          <StoreField
            stores={stores}
            value={input.store}
            onChange={(store) =>
              onChange(
                input.kind === "value" ? { ...input, store, field: "" } : { ...input, store },
              )
            }
          />
        ) : null}
        {input.kind === "value" ? (
          <Field label={t("heldIn")} help={t("heldInHint")}>
            {({ id, describedBy }) => (
              <Select
                id={id}
                aria-describedby={describedBy}
                value={input.field === "" ? null : input.field}
                placeholder={t("pickField")}
                options={fields
                  .filter(({ type }) => type === "choice" || type === "text")
                  .map(({ name, label }) => ({ value: name, label: text(label) }))}
                onChange={(field) => onChange({ ...input, field })}
              />
            )}
          </Field>
        ) : null}
        {input.kind === "text" ? (
          <Field label={t("startsWith")}>
            {({ id }) => (
              <Input
                id={id}
                value={input.initial}
                onChange={({ target }) => onChange({ ...input, initial: target.value })}
              />
            )}
          </Field>
        ) : null}
      </Pair>
      {input.kind === "number" ? (
        <div className="grid grid-cols-3 gap-3">
          {(["initial", "min", "max"] as const).map((name) => (
            <Field key={name} label={t(`number_${name}`)}>
              {({ id }) => (
                <NumberField
                  id={id}
                  value={input[name]}
                  onChange={(value) => onChange({ ...input, [name]: value ?? 0 })}
                />
              )}
            </Field>
          ))}
        </div>
      ) : null}
      {input.kind === "choice" ? (
        <Field label={t("choices")} help={t("choicesHint")}>
          {({ id, describedBy }) => (
            <ListField
              id={id}
              aria-describedby={describedBy}
              value={input.options}
              onChange={(options) => onChange({ ...input, options, initial: options[0] ?? "" })}
            />
          )}
        </Field>
      ) : null}
      {input.kind === "toggle" ? (
        <Checkbox
          checked={input.initial}
          label={t("startsOn")}
          onChange={(initial) => onChange({ ...input, initial })}
        />
      ) : null}
      {isOfDaive(input) ? (
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          <Checkbox
            checked={input.optional === true}
            label={t("optional")}
            description={t("optionalHint")}
            onChange={(optional) => onChange(marked(input, "optional", optional))}
          />
          <Checkbox
            checked={input.once === true}
            label={t("once")}
            description={t("onceHint")}
            onChange={(once) => onChange(marked(input, "once", once))}
          />
        </div>
      ) : null}
    </>
  )
}

type OfDaive = Extract<AskedInput, { readonly kind: "reference" | "view" | "value" }>
const marked = (input: OfDaive, name: "optional" | "once", on: boolean): OfDaive => {
  const { [name]: _, ...rest } = input
  return (on ? { ...rest, [name]: true } : rest) as OfDaive
}

const StoreField = ({
  stores,
  value,
  onChange,
}: {
  readonly stores: ReadonlyArray<StoreInfo>
  readonly value: string
  readonly onChange: (store: string) => void
}) => {
  const t = useT(TemplatesMessages)
  const text = useText()
  return (
    <Field label={t("store")}>
      {({ id }) => (
        <Select
          id={id}
          value={value === "" ? null : value}
          placeholder={value || t("pickStore")}
          options={stores.map(({ id, name }) => ({ value: id, label: text(name) }))}
          onChange={onChange}
        />
      )}
    </Field>
  )
}

const Reads = ({ catalog, change }: EditorProps) => {
  const t = useT(TemplatesMessages)
  const { value: stores = NO_STORE } = useLoadable(storesAtom)
  const { reads } = catalog
  const [first] = stores
  const replace = (index: number, read: CatalogRead) => {
    const before = reads[index]
    const next = reads.map((one, at) => (at === index ? read : one))
    change({ reads: before === undefined ? next : renamedRead(next, before.name, read.name) })
  }
  return (
    <div className="flex flex-col items-start gap-3">
      {reads.length === 0 ? <p className="text-body text-tertiary">{t("noReads")}</p> : null}
      <ul aria-label={t("reads")} className="flex w-full flex-col gap-3 empty:hidden">
        {reads.map((read, index) => (
          <Entry
            // Its name is being typed.
            key={index}
            label={t("removeOne", { name: read.name })}
            onRemove={() => change({ reads: reads.filter((_, at) => at !== index) })}
          >
            <ReadFields
              read={read}
              stores={stores}
              inputs={catalog.inputs}
              taken={[...TAKEN, ...reads.filter((_, at) => at !== index).map(({ name }) => name)]}
              before={reads.slice(0, index).map(({ name }) => name)}
              onChange={(next) => replace(index, next)}
            />
          </Entry>
        ))}
      </ul>
      <Button
        size="sm"
        icon={Plus}
        disabledReason={first === undefined ? t("noStoreYet") : undefined}
        onClick={() => {
          if (first === undefined) return
          const name = freeName(
            first.id.split(".")[1]?.replace(/\W/g, "_") || "items",
            reads.map((one) => one.name),
          )
          change({ reads: [...reads, { name, store: first.id }] })
        }}
      >
        {t("addRead")}
      </Button>
    </div>
  )
}

/** A list cannot have a choice whose value is empty. */
const ANY = "*"
const asInput = (name: string) => `{{ ${name} }}`
/** Without what says nothing. */
const setIn = (read: CatalogRead, name: "view" | "id" | "tiedTo", value: string): CatalogRead => {
  const { [name]: _, ...rest } = read
  return value === ANY ? rest : { ...rest, [name]: value }
}

const ReadFields = ({
  read,
  stores,
  inputs,
  taken,
  before,
  onChange,
}: {
  readonly read: CatalogRead
  readonly stores: ReadonlyArray<StoreInfo>
  readonly inputs: ReadonlyArray<AskedInput>
  readonly taken: ReadonlyArray<string>
  /** The reads it may be tied to. */
  readonly before: ReadonlyArray<string>
  readonly onChange: (read: CatalogRead) => void
}) => {
  const t = useT(TemplatesMessages)
  const text = useText()
  const { value: views = [] } = useLoadable(viewsAtom)
  const store = stores.find(({ id }) => id === read.store)
  const drawn = useDrawnFields(store?.fields ?? NO_FIELDS)
  const fromInputs = (kept: (input: AskedInput) => boolean) =>
    inputs.filter(kept).map(({ name, label }) => ({
      value: asInput(name),
      label: t("fromInput", { name: label || name }),
    }))
  // An input is picked as any other value is.
  const given = fromInputs(({ kind }) => kind !== "view" && kind !== "toggle")
  const fields = drawn.map((field) =>
    field.type === "choice" ? { ...field, options: [...given, ...(field.options ?? [])] } : field,
  )
  const ids = fromInputs((input) => input.kind === "reference" && input.of === store?.prefix)
  return (
    <>
      <Pair>
        <OwnName
          help={t("readNameHint", { name: read.name })}
          value={read.name}
          taken={taken}
          onChange={(name) => onChange({ ...read, name })}
        />
        <StoreField
          stores={stores}
          value={read.store}
          onChange={(next) => onChange({ name: read.name, store: next })}
        />
        <Field label={t("readView")}>
          {({ id }) => (
            <Select
              id={id}
              value={read.view ?? ANY}
              placeholder={read.view}
              options={[
                { value: ANY, label: t("everyItem") },
                ...fromInputs((input) => input.kind === "view" && input.store === read.store),
                ...views
                  .filter((view) => view.store === read.store && readSpaceView(view.id) === null)
                  .map(({ id, name }) => ({ value: id, label: text(name) })),
              ]}
              onChange={(view) => onChange(setIn(read, "view", view))}
            />
          )}
        </Field>
        <Field label={t("most")}>
          {({ id }) => (
            <NumberField
              id={id}
              min={1}
              max={1000}
              value={read.most ?? MOST}
              onChange={(most) => onChange({ ...read, most: most ?? MOST })}
            />
          )}
        </Field>
        {before.length === 0 && read.tiedTo === undefined ? null : (
          <Field label={t("tiedTo")} help={t("tiedToHint")}>
            {({ id, describedBy }) => (
              <Select
                id={id}
                aria-describedby={describedBy}
                value={read.tiedTo ?? ANY}
                placeholder={read.tiedTo}
                options={[
                  { value: ANY, label: t("tiedToAny") },
                  ...before.map((name) => ({ value: name, label: name })),
                ]}
                onChange={(tiedTo) => onChange(setIn(read, "tiedTo", tiedTo))}
              />
            )}
          </Field>
        )}
        {ids.length === 0 && read.id === undefined ? null : (
          <Field label={t("onlyOne")}>
            {({ id }) => (
              <Select
                id={id}
                value={read.id ?? ANY}
                placeholder={read.id}
                options={[{ value: ANY, label: t("everyItem") }, ...ids]}
                onChange={(one) => onChange(setIn(read, "id", one))}
              />
            )}
          </Field>
        )}
      </Pair>
      <ConditionEditor
        aria-label={t("conditions")}
        fields={fields}
        conditions={read.conditions ?? []}
        onChange={(conditions) => {
          const { conditions: _, ...rest } = read
          onChange(conditions.length === 0 ? rest : { ...rest, conditions })
        }}
      />
    </>
  )
}

const Actions = ({ catalog, change }: EditorProps) => {
  const t = useT(TemplatesMessages)
  const text = useText()
  const { value: known } = useLoadable(abilitiesAtom)
  return (
    <ChoiceList
      aria-label={t("actions")}
      empty={t("noAction")}
      value={catalog.actions}
      choices={known?.actions
        .filter(({ effect }) => effect === "write")
        .map(({ id, title, plugin }) => ({
          ...{ value: id, label: text(title), description: id, group: text(plugin) },
        }))}
      onChange={(actions) => change({ actions })}
    />
  )
}
