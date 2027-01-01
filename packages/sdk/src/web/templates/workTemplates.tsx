import { actionIconOf, List, RelativeTime, Row, StateMark, Table } from "@daive/ui"
import { useFormatters, useT, useText } from "@daive/ui/i18n/react"
import type { TemplateComponent, TemplateProps } from "../../contracts/ui/index.ts"
import {
  ME,
  type StoreField,
  type StoreItem,
  type StoreValue,
  viewHref,
  type WorkEntry,
} from "../../work/index.ts"
import { SdkMessages } from "../messages.ts"
import { useLoadable } from "../query.ts"
import { itemsAtom, runnablesAtom, storesAtom, viewsAtom, workOfAtom } from "../work/client.ts"
import { TemplateBox } from "./TemplateBox.tsx"

type StoreTemplate = Omit<TemplateProps, "inputs"> & {
  readonly inputs: { readonly view: string | null; readonly most?: number }
}

/** The items of a view, in a store that nothing here knows, and what says them in a frame. */
const useItems = ({ template, inputs: { view: asked, most = 0 } }: StoreTemplate) => {
  const t = useT(SdkMessages)
  const text = useText()
  const id = template.of ?? ""
  const store = useLoadable(storesAtom).value?.find((one) => one.id === id)
  const view = useLoadable(viewsAtom).value?.find((one) => one.id === asked)
  const { state, value, retry } = useLoadable(itemsAtom({ store: id, view: asked, most }))
  return {
    fields: store?.fields ?? [],
    box: {
      title: text(view?.name ?? template.name),
      icon: actionIconOf(template.icon),
      href: store === undefined ? undefined : asked === null ? store.href : viewHref(store, asked),
      state,
      errorTitle: t("itemsUnreadable"),
      onRetry: retry,
    },
    total: value?.total,
  }
}

const ItemList = (props: StoreTemplate) => {
  const { box, total } = useItems(props)
  return (
    <TemplateBox {...box} count={total} padding="none" isEmpty={({ items }) => items.length === 0}>
      {({ items }) => (
        <List
          variant="plain"
          aria-label={box.title}
          items={items}
          getKey={({ id }) => id}
          renderRow={({ title, href }) => <Row href={href} title={title} titleHint={title} />}
        />
      )}
    </TemplateBox>
  )
}

const ItemTable = (props: StoreTemplate) => {
  const t = useT(SdkMessages)
  const text = useText()
  const { box, fields, total } = useItems(props)
  const cells = ({ values, title, href }: StoreItem) => ({
    "": (
      <a href={href} className="text-link hover:underline">
        {title}
      </a>
    ),
    ...Object.fromEntries(
      fields.map((field) => [field.name, <Held key="" field={field} value={values[field.name]} />]),
    ),
  })
  return (
    <TemplateBox {...box} count={total} isEmpty={({ items }) => items.length === 0}>
      {({ items }) => (
        <Table
          label={box.title}
          columns={[
            { key: "", label: t("itemTitle") },
            ...fields.map(({ name, label }) => ({ key: name, label: text(label) })),
          ]}
          rows={items.map(cells)}
        />
      )}
    </TemplateBox>
  )
}

/** What an item holds in a field, as a person reads it. */
const Held = ({
  field,
  value = null,
}: {
  readonly field: StoreField
  readonly value: StoreValue | undefined
}) => {
  const t = useT(SdkMessages)
  const text = useText()
  const f = useFormatters()
  if (value === null || value === "") return null
  if (typeof value === "boolean") return t(value ? "yes" : "no")
  if (typeof value === "number") {
    return field.type === "date" ? <RelativeTime at={value} /> : f.number(value)
  }
  const said = (one: string) => {
    const option = field.options?.find((option) => option.value === one)
    return option === undefined ? one : text(option.label)
  }
  const all = typeof value === "string" ? [value] : value
  // One that is me is there by their name already.
  return all
    .filter((one) => one !== ME)
    .map(said)
    .join(", ")
}

const ItemNumber = (props: StoreTemplate) => {
  const f = useFormatters()
  const { box } = useItems(props)
  return (
    <TemplateBox {...box}>
      {({ total }) => (
        <p className="text-[30px] leading-9 font-semibold tracking-tight text-primary tabular-nums">
          {f.number(total)}
        </p>
      )}
    </TemplateBox>
  )
}

const goesOn = ({ state }: WorkEntry) =>
  state !== "done" && state !== "failed" && state !== "stopped"

/** The last runs of something, the one that runs first. */
const Progress = ({
  template,
  inputs: { runnable: id, most },
}: Omit<TemplateProps, "inputs"> & {
  readonly inputs: { readonly runnable: string; readonly most: number }
}) => {
  const t = useT(SdkMessages)
  const text = useText()
  const kind = template.of ?? ""
  const { value: all } = useLoadable(runnablesAtom)
  const one = all?.runnables.find((other) => other.kind === kind && other.id === id)
  const { state, retry } = useLoadable(workOfAtom({ item: null, runnable: { kind, id } }))
  const title = one?.name ?? text(template.name)
  return (
    <TemplateBox
      title={title}
      icon={actionIconOf(one?.icon ?? template.icon)}
      href={one?.href}
      state={state}
      isEmpty={(runs) => runs.length === 0}
      empty={t("nothingRan")}
      errorTitle={t("runsUnreadable")}
      onRetry={retry}
      padding="none"
    >
      {(runs) => (
        <List
          variant="plain"
          aria-label={title}
          items={[
            ...runs.filter((run) => goesOn(run)),
            ...runs.filter((run) => !goesOn(run)),
          ].slice(0, most)}
          getKey={({ href }) => href}
          renderRow={({ href, state: now, at, item }) => (
            <Row
              href={href}
              leading={<StateMark state={now} iconOnly />}
              title={item?.title ?? title}
              trailing={<RelativeTime at={at} />}
            />
          )}
        />
      )}
    </TemplateBox>
  )
}

/** What draws the templates of any store and of anything that runs: see `templatesOfStore`. */
export const workTemplates: Readonly<Record<string, TemplateComponent>> = {
  list: ItemList,
  table: ItemTable,
  number: ItemNumber,
  progress: Progress,
}
