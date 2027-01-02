import type { TemplateGiven } from "@daive/sdk/contracts/ui"
import type { TemplateValues } from "@daive/sdk/plugin"
import {
  gatheredAtom,
  RunMenu,
  storesAtom,
  TemplateBox,
  useConfirmedAction,
  useLoadable,
} from "@daive/sdk/web"
import type { ItemRef } from "@daive/sdk/work"
import { Loadable, toast } from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { type Catalog, catalogId } from "../shared/catalog.ts"
import { TemplatesMessages } from "../shared/messages.ts"
import type { ListedTemplate } from "../shared/template.ts"
import { templatesAtom } from "./client.ts"
import { templateIcon } from "./look.ts"
import { useStoreData } from "./StoreView.tsx"
import { TemplateView } from "./TemplateView.tsx"

type Given = TemplateGiven<TemplateValues>
type OfStores = ListedTemplate & { readonly catalog: Catalog }

/** What draws the templates I wrote, in the place of any other. */
export const Mine = (props: Given) => {
  const t = useT(TemplatesMessages)
  const text = useText()
  const { state, value, retry } = useLoadable(templatesAtom)
  const found = value?.templates.find(({ id }) => catalogId(id) === props.template.id)
  if (found !== undefined && found.catalog !== null) {
    return <Drawn {...props} file={{ ...found, catalog: found.catalog }} />
  }
  return (
    <TemplateBox
      title={text(props.template.name)}
      state={
        state._tag === "Failed"
          ? state
          : value === undefined
            ? Loadable.loading
            : Loadable.failed(t("unknownTemplate"))
      }
      errorTitle={t("templatesUnreadable")}
      onRetry={retry}
    >
      {() => null}
    </TemplateBox>
  )
}

const Drawn = ({ template, inputs, file }: Given & { readonly file: OfStores }) => {
  const t = useT(TemplatesMessages)
  const text = useText()
  const { state, retry } = useStoreData(file.catalog, inputs)
  const { ask, pending, done, dialog } = useConfirmedAction()
  const item = useItemIn(file.catalog, inputs)
  return (
    <>
      <TemplateBox
        title={text(template.name)}
        icon={templateIcon(file)}
        state={state}
        errorTitle={t("itemsUnreadable")}
        onRetry={retry}
        actions={item === null ? undefined : <RunOn {...item} />}
      >
        {({ data, fields }) => (
          <TemplateView
            template={{ ...file, fields }}
            data={data}
            running={pending}
            done={done}
            onAct={(action, input) => {
              if (file.catalog.actions.includes(action)) void ask(action, input)
              else toast({ tone: "warning", title: t("actionUndeclared", { action }) })
            }}
          />
        )}
      </TemplateBox>
      {dialog}
    </>
  )
}

/** The item it is about, when one of its inputs is one: what runs may be started on it. */
const useItemIn = ({ inputs }: Catalog, values: TemplateValues): ItemRef | null => {
  const { value: stores = [] } = useLoadable(storesAtom)
  for (const input of inputs) {
    const id = values[input.name]
    if (input.kind !== "reference" || typeof id !== "string") continue
    const store = stores.find(({ prefix }) => prefix === input.of)
    if (store !== undefined) return { store: store.id, id }
  }
  return null
}

const RunOn = ({ store, id }: ItemRef) => {
  const { value } = useLoadable(gatheredAtom([{ name: "item", store, id, most: 1 }]))
  const [item] = value?.item?.items ?? []
  return item === undefined ? null : (
    <RunMenu size="sm" variant="secondary" item={{ store, id, title: item.title }} />
  )
}
