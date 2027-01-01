import type { PageProps } from "@daive/sdk/contracts/ui"
import { refsOf, type SchemaFields } from "@daive/sdk/schema"
import { FieldsEditor, navigate, RemoveButton, useDraft, useLoadable, useRun } from "@daive/sdk/web"
import {
  AsyncContent,
  EmptyState,
  FormActionBar,
  ListSkeleton,
  Page,
  PageHeader,
  schemaIsWhole,
} from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { Braces } from "lucide-react"
import { useState } from "react"
import { DataMessages } from "../../shared/dataMessages.ts"
import { client, schemasAtom } from "./client.ts"

/** The fields of a schema. */
export const SchemaPage = ({ params }: PageProps) => {
  const t = useT(DataMessages)
  const { state, retry } = useLoadable(schemasAtom)
  return (
    <AsyncContent
      state={state}
      skeleton={<ListSkeleton />}
      errorTitle={t("schemasUnreadable")}
      onRetry={retry}
    >
      {({ schemas }) => {
        const schema = schemas.find(({ name }) => name === params.name)
        return schema === undefined ? (
          <EmptyState icon={Braces} title={t("unknownSchema")} />
        ) : (
          <Shown
            key={schema.name}
            {...schema}
            users={schemas.flatMap(({ name, fields }) =>
              name !== schema.name && refsOf(fields).includes(schema.name) ? [name] : [],
            )}
          />
        )
      }}
    </AsyncContent>
  )
}

const Shown = ({
  name,
  file,
  version,
  fields,
  users,
}: {
  readonly name: string
  readonly file: string
  readonly version: string
  readonly fields: SchemaFields
  /** The schemas that point at it. */
  readonly users: ReadonlyArray<string>
}) => {
  const t = useT(DataMessages)
  const draft = useDraft(fields, version)
  const [unread, setUnread] = useState(false)
  const save = useRun(client.mutation("SaveSchema"))
  const remove = useRun(client.mutation("RemoveSchema"))
  return (
    <Page
      header={
        <PageHeader
          size="detail"
          breadcrumb={[{ label: t("schemas"), href: "/schemas" }]}
          title={name}
          documentTitle={name}
          description={
            users.length === 0 ? file : `${file} · ${t("usedBy", { names: users.join(", ") })}`
          }
          actions={
            <RemoveButton
              label={t("remove")}
              title={t("removeTitle", { name })}
              body={t("removeBody")}
              confirmLabel={t("remove")}
              onRemove={async () => {
                if ((await remove.run({ payload: { name } })) !== null) navigate("/schemas")
              }}
            />
          }
        />
      }
    >
      <FieldsEditor
        key={draft.discards}
        aria-label={t("fields")}
        of={name}
        fields={draft.value}
        onChange={draft.change}
        onUnread={setUnread}
      />
      <FormActionBar
        width="full"
        dirty={draft.dirty || unread}
        pending={save.pending}
        disabledReason={unread || !schemaIsWhole(draft.value) ? t("fieldsUnfinished") : undefined}
        onSave={async () => {
          const written = draft.value
          const done = await save.run({ payload: { name, fields: written, was: draft.on } })
          if (done !== null) draft.settle(written)
        }}
        onDiscard={draft.discard}
      />
    </Page>
  )
}
