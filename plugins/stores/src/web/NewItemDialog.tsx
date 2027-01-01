import { navigate, useRun } from "@daive/sdk/web"
import { Button, Dialog, Form, SchemaFields } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { useState } from "react"
import { itemHref } from "../shared/item.ts"
import { StoresMessages } from "../shared/messages.ts"
import type { ListedStore } from "../shared/plugin.ts"
import { client } from "./client.ts"
import { useItemForm } from "./useItemForm.tsx"

export const NewItemDialog = ({
  store: { id, fields },
  onClose,
}: {
  readonly store: ListedStore
  readonly onClose: () => void
}) => {
  const t = useT(StoresMessages)
  const add = useRun(client.mutation("AddItem"))
  const [values, setValues] = useState<Readonly<Record<string, unknown>>>({})
  const { drawn, given, filled, wrong, disabledReason } = useItemForm(fields, values)
  const submit = async () => {
    if (disabledReason !== undefined || add.pending) return
    const done = await add.run({ payload: { store: id, values: filled } })
    if (done !== null) navigate(itemHref(id, done.value))
  }
  return (
    <Dialog
      open
      onOpenChange={onClose}
      size="lg"
      title={t("newItem")}
      dirty={Object.keys(values).length > 0}
      footer={
        <>
          <Button onClick={onClose}>{t("cancel")}</Button>
          <Button
            variant="primary"
            pending={add.pending}
            disabledReason={disabledReason}
            onClick={() => void submit()}
          >
            {t("create")}
          </Button>
        </>
      }
    >
      <Form onSubmit={() => void submit()} aria-label={t("newItem")}>
        <SchemaFields
          fields={drawn}
          values={values}
          // One that is still empty is not wrong yet.
          issues={Object.fromEntries([...wrong].filter(([name]) => Object.hasOwn(filled, name)))}
          onChange={(name, value) => setValues((all) => ({ ...all, [name]: given(value) }))}
        />
      </Form>
    </Dialog>
  )
}
