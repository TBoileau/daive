import { FieldsEditor, FileCard, GuidedForm } from "@daive/sdk/web"
import {
  actionIconOf,
  Field,
  IconPicker,
  Input,
  PreviewCard,
  Row,
  Select,
  schemaIsWhole,
  Tagline,
} from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { Eye, Heading, Rows3, Tag } from "lucide-react"
import { type ReactNode, useState } from "react"
import { type OwnStore, titleAfter, titlesIn } from "../shared/item.ts"
import { StoresMessages } from "../shared/messages.ts"
import { nameOf } from "./look.tsx"

/** What a store is, step by step: how it is called, and what its items hold. */
export const StoreForm = ({
  draft: { value: store, dirty, change: changeTo, discard, discards },
  isNew = false,
  file,
  pending,
  notice,
  onSave,
}: {
  readonly draft: {
    readonly value: OwnStore
    readonly dirty: boolean
    readonly change: (store: OwnStore) => void
    readonly discard: () => void
    readonly discards: number
  }
  readonly isNew?: boolean
  /** Where it is kept, once it is. */
  readonly file?: string
  readonly pending: boolean
  /** What saving would do to its items. */
  readonly notice?: ReactNode
  readonly onSave: () => void
}) => {
  const t = useT(StoresMessages)
  const [unread, setUnread] = useState(false)
  const change = (next: Partial<OwnStore>) => changeTo({ ...store, ...next })
  const titles = titlesIn(store.fields)
  const isWhole = !unread && schemaIsWhole(store.fields)
  const fieldsReason =
    store.fields.length === 0
      ? t("needsField")
      : !isWhole
        ? t("fieldsUnfinished")
        : titles.length === 0
          ? t("needsTitle")
          : undefined
  const isNamed = store.name.trim() !== ""
  const names = store.fields.map(nameOf).join(", ")
  return (
    <GuidedForm
      isNew={isNew}
      createLabel={t("create")}
      closeHref="/stores"
      dirty={dirty || unread}
      pending={pending}
      disabledReason={isNamed ? fieldsReason : t("needsName")}
      onSave={onSave}
      onDiscard={discard}
      aside={<Preview store={store} file={file} />}
      steps={[
        {
          id: "identity",
          title: t("stepIdentity"),
          summary: [store.name, store.one].filter(Boolean).join(" · "),
          sections: [
            {
              id: "identity",
              icon: Tag,
              title: t("whatItIs"),
              description: t("whatItIsHint"),
              status: isNamed ? "done" : "pending",
              children: (
                <>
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
                  <Field label={t("icon")}>
                    {({ id, labelId }) => (
                      <div>
                        <IconPicker
                          id={id}
                          aria-labelledby={labelId}
                          value={store.icon}
                          onChange={(icon) => change({ icon: icon ?? "play" })}
                        />
                      </div>
                    )}
                  </Field>
                </>
              ),
            },
          ],
        },
        {
          id: "fields",
          title: t("fields"),
          description: t("fieldsHint"),
          summary: names,
          sections: [
            {
              id: "fields",
              icon: Rows3,
              title: t("whatItemsHold"),
              status: store.fields.length === 0 ? "pending" : isWhole ? "done" : { issues: 1 },
              children: (
                <>
                  {notice}
                  <FieldsEditor
                    key={discards}
                    aria-label={t("fields")}
                    fields={store.fields}
                    onChange={(fields) => change({ fields, title: titleAfter(store, fields) })}
                    onUnread={setUnread}
                  />
                </>
              ),
            },
            {
              id: "title",
              icon: Heading,
              title: t("titleField"),
              description: t("titleHint"),
              status: titles.length === 0 ? "pending" : "done",
              children: (
                <Select
                  className="w-full"
                  aria-label={t("titleField")}
                  value={store.title}
                  options={titles.map((field) => ({ value: field.name, label: nameOf(field) }))}
                  onChange={(title) => change({ title })}
                />
              ),
            },
          ],
        },
        {
          id: "review",
          title: t("stepReview"),
          description: t("stepReviewHint"),
          children: notice,
        },
      ]}
    />
  )
}

/** An item as the list will show it. */
const Preview = ({
  store: { one, icon, title, fields, name },
  file,
}: {
  readonly store: OwnStore
  readonly file: string | undefined
}) => {
  const t = useT(StoresMessages)
  const Icon = actionIconOf(icon)
  const others = fields.filter((field) => field.name !== title)
  return (
    <>
      <PreviewCard title={t("anItem")} icon={Eye}>
        <div className="rounded-lg border border-subtle">
          <Row
            leading={<Icon aria-hidden className="size-4 text-tertiary" />}
            title={one || name || t("oneExample")}
          />
        </div>
        {others.length === 0 ? null : (
          <div className="mt-3 flex flex-wrap gap-1">
            {others.map((field) => (
              <Tagline key={field.name}>{nameOf(field)}</Tagline>
            ))}
          </div>
        )}
      </PreviewCard>
      {file === undefined ? null : <FileCard file={file} />}
    </>
  )
}
