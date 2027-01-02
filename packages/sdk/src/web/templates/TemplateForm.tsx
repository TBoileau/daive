import {
  Combobox,
  type FieldDescriptor,
  RelationControl,
  type RelationControlProps,
  TemplateInputs,
} from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { AsyncResult, Atom } from "effect/reactivity"
import { type ReactNode, useCallback, useMemo, useState } from "react"
import type { Text } from "../../i18n/index.ts"
import {
  askedBy,
  type TemplateInfo,
  type TemplateInput,
  type TemplateValues,
} from "../../plugin/index.ts"
import { type Reference, readSpaceView, type View } from "../../work/index.ts"
import { SdkMessages } from "../messages.ts"
import { useLoadable, useRun } from "../query.ts"
import {
  itemsAtom,
  namedAtom,
  searchReferencesAtom,
  storesAtom,
  viewsAtom,
} from "../work/client.ts"
import { ofSetting } from "../work/descriptors.ts"

/** How many items are read to know what a field of them holds. */
const READ = 5000

interface Known {
  readonly text: (words: Text) => string
  readonly everyItem: string
  readonly views: ReadonlyArray<View>
  readonly given: TemplateValues
}

/** The field of each input; plain data has none, for nobody types it. */
const fieldOf = (
  name: string,
  input: TemplateInput,
  { text, everyItem, views, given }: Known,
): ReadonlyArray<FieldDescriptor> => {
  if (input.kind === "content") return []
  if (input.kind !== "reference" && input.kind !== "view" && input.kind !== "value") {
    return [ofSetting(name, input)]
  }
  const base = {
    ...{ name, label: input.label, required: input.optional !== true },
    ...(input.help === undefined ? {} : { help: input.help }),
  }
  if (input.kind === "reference") {
    return [{ ...base, kind: "relation", of: `reference/${input.of}`, many: false }]
  }
  if (input.kind === "value") {
    return [{ ...base, kind: "relation", of: `value/${input.store}/${input.field}`, many: false }]
  }
  return [
    {
      ...{ ...base, kind: "select" },
      options: [
        ...(input.optional === true ? [{ value: "", label: everyItem }] : []),
        ...views
          // That of a space is offered in this space alone.
          .filter(
            ({ id, store }) =>
              store === input.store && (readSpaceView(id) === null || id === given[name]),
          )
          .map((view) => ({ value: view.id, label: text(view.name) })),
      ],
    },
  ]
}

export interface TemplateFormProps {
  /** What is asked for; nothing without one. */
  readonly template: TemplateInfo | null
  readonly values?: TemplateValues
  readonly description?: ReactNode
  readonly submitLabel: string
  readonly busy?: boolean
  readonly onSubmit: (inputs: TemplateValues) => void
  readonly onClose: () => void
}

/** What a template shows, chosen among what there is in Daive. */
export const TemplateForm = ({
  template,
  values = {},
  description,
  submitLabel,
  busy,
  onSubmit,
  onClose,
}: TemplateFormProps) => {
  const t = useT(SdkMessages)
  const text = useText()
  const { value: views = [] } = useLoadable(viewsAtom)
  if (template === null) return null
  const inputs = Object.entries(template.inputs)
  const initial = Object.fromEntries(
    inputs.flatMap(([name, input]) =>
      "initial" in input
        ? [[name, input.initial] as const]
        : // Without a view it shows every item, which is a choice of its list.
          input.kind === "view" && input.optional === true
          ? [[name, ""] as const]
          : [],
    ),
  )
  // What was left out is kept as `null`, which a list shows as no choice at all.
  const given = Object.fromEntries(Object.entries(values).filter(([, value]) => value !== null))
  return (
    <RelationControl value={Picker}>
      <TemplateInputs
        open
        onOpenChange={(open) => {
          if (!open) onClose()
        }}
        title={text(template.name)}
        description={description ?? text(template.description)}
        fields={inputs.flatMap(([name, input]) =>
          fieldOf(name, input, { text, everyItem: t("everyItem"), views, given }),
        )}
        values={{ ...initial, ...given }}
        submitLabel={submitLabel}
        busy={busy}
        onSubmit={(chosen) => onSubmit(askedBy(template, chosen as TemplateValues))}
      />
    </RelationControl>
  )
}

const Picker = (props: RelationControlProps) => {
  const [kind, ...of] = props.of.split("/")
  return kind === "value" ? (
    <ValuePicker {...props} store={of[0] ?? ""} field={of[1] ?? ""} />
  ) : (
    <ReferencePicker {...props} prefix={of[0] ?? ""} />
  )
}

const shared = ({ id, invalid, ...props }: RelationControlProps) => ({
  ...{ id, invalid, "aria-describedby": props["aria-describedby"] },
})

const NOTHING: ReturnType<typeof namedAtom> = Atom.make(AsyncResult.initial())
/** What a template is given for it. */
const askedAs = ({ whole, id }: Reference) => whole ?? id

/** One of the things that are cited: an issue, an agent. I type to find it. */
const ReferencePicker = ({
  prefix,
  ...props
}: RelationControlProps & { readonly prefix: string }) => {
  const t = useT(SdkMessages)
  const text = useText()
  const { run } = useRun(searchReferencesAtom)
  const [seen, setSeen] = useState<ReadonlyMap<string, string>>(new Map())
  const value = typeof props.value === "string" && props.value !== "" ? props.value : null
  // It is kept by an id that says nothing: what it is called is read, unless I just picked it.
  const isNamed = value === null || seen.has(value)
  const { value: named } = useLoadable(isNamed ? NOTHING : namedAtom(`${prefix}/${value}`))
  const nameOf = (id: string) =>
    seen.get(id) ?? named?.find((one) => askedAs(one) === id)?.title ?? id
  // The list asks again each time this changes, and what it finds draws it again: it stays the same.
  const search = useCallback(
    async (typed: string) => {
      const found = (await run({ payload: { prefix, typed } }))?.value ?? []
      setSeen(
        (before) => new Map([...before, ...found.map((one) => [askedAs(one), one.title] as const)]),
      )
      return found.map((one) => ({
        ...{ value: askedAs(one), label: one.title },
        description: [one.title === one.id ? null : one.id, one.detail && text(one.detail)]
          .filter(Boolean)
          .join(" · "),
      }))
    },
    [prefix, text],
  )
  return (
    <Combobox
      {...shared(props)}
      value={value}
      onChange={props.onChange}
      placeholder={t("searchOne")}
      labelOf={nameOf}
      options={search}
    />
  )
}

/** What the items of a store hold in one of their fields: a milestone. */
const ValuePicker = ({
  store,
  field: name,
  ...props
}: RelationControlProps & { readonly store: string; readonly field: string }) => {
  const t = useT(SdkMessages)
  const text = useText()
  const field = useLoadable(storesAtom)
    .value?.find((one) => one.id === store)
    ?.fields.find((one) => one.name === name)
  const { value: items } = useLoadable(itemsAtom({ store, view: null, most: READ }))
  const options = useMemo(() => {
    const held = new Set(
      (items?.items ?? []).flatMap(({ values }) => {
        const value = values[name] ?? []
        return typeof value === "string" ? [value] : Array.isArray(value) ? value : []
      }),
    )
    return [...held]
      .filter((value) => value !== "")
      .map((value) => {
        const option = field?.options?.find((one) => one.value === value)
        return { value, label: option === undefined ? value : text(option.label) }
      })
      .toSorted((a, b) => a.label.localeCompare(b.label))
  }, [items, field, name, text])
  return (
    <Combobox
      {...shared(props)}
      value={typeof props.value === "string" && props.value !== "" ? props.value : null}
      onChange={props.onChange}
      placeholder={t("searchOne")}
      options={options}
    />
  )
}
