import { FieldsEditor } from "@daive/sdk/web"
import { Field, FormActionBar, IconPicker, Input, Section, Select, schemaIsWhole } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { type ReactNode, useState } from "react"
import { type OwnStore, titleAfter, titlesIn } from "../shared/item.ts"
import { StoresMessages } from "../shared/messages.ts"
import { nameOf } from "./look.tsx"

/** What a store is: how it is called, and what its items hold. */
export const StoreForm = ({
  draft: { value: store, dirty, change: changeTo, discard },
  isNew = false,
  pending,
  notice,
  onSave,
}: {
  readonly draft: {
    readonly value: OwnStore
    readonly dirty: boolean
    readonly change: (store: OwnStore) => void
    readonly discard: () => void
  }
  readonly isNew?: boolean
  readonly pending: boolean
  /** What saving would do to its items. */
  readonly notice?: ReactNode
  readonly onSave: () => void
}) => {
  const t = useT(StoresMessages)
  const [unread, setUnread] = useState(false)
  const change = (next: Partial<OwnStore>) => changeTo({ ...store, ...next })
  const titles = titlesIn(store.fields)
  const disabledReason =
    store.name.trim() === ""
      ? t("needsName")
      : store.fields.length === 0
        ? t("needsField")
        : unread || !schemaIsWhole(store.fields)
          ? t("fieldsUnfinished")
          : titles.length === 0
            ? t("needsTitle")
            : undefined
  return (
    <>
      <div className="grid max-w-2xl gap-4 @md:grid-cols-2">
        <Field label={t("name")} required>
          {({ id }) => (
            <Input
              id={id}
              autoFocus={isNew}
              value={store.name}
              placeholder={t("nameExample")}
              onChange={({ target }) => change({ name: target.value })}
            />
          )}
        </Field>
        <Field label={t("icon")}>
          {({ id, labelId }) => (
            <IconPicker
              id={id}
              aria-labelledby={labelId}
              value={store.icon}
              onChange={(icon) => change({ icon: icon ?? "play" })}
            />
          )}
        </Field>
        <Field label={t("one")} help={t("oneHint")}>
          {({ id, describedBy }) => (
            <Input
              id={id}
              aria-describedby={describedBy}
              value={store.one}
              placeholder={t("oneExample")}
              onChange={({ target }) => change({ one: target.value })}
            />
          )}
        </Field>
        <Field label={t("titleField")} help={t("titleHint")}>
          {({ id, describedBy }) => (
            <Select
              id={id}
              aria-describedby={describedBy}
              value={store.title}
              options={titles.map((field) => ({ value: field.name, label: nameOf(field) }))}
              onChange={(title) => change({ title })}
            />
          )}
        </Field>
      </div>
      <Section title={t("fields")} description={t("fieldsHint")}>
        {notice}
        <FieldsEditor
          aria-label={t("fields")}
          fields={store.fields}
          onChange={(fields) => change({ fields, title: titleAfter(store, fields) })}
          onUnread={setUnread}
        />
      </Section>
      <FormActionBar
        width="full"
        persistent={isNew}
        saveWhenClean={isNew}
        saveLabel={isNew ? t("create") : undefined}
        dirty={dirty || unread}
        pending={pending}
        disabledReason={disabledReason}
        onSave={onSave}
        onDiscard={discard}
      />
    </>
  )
}
