import { FileProblems, navigate, useLoadable, useRun } from "@daive/sdk/web"
import {
  AsyncContent,
  Button,
  EmptyState,
  List,
  ListSkeleton,
  Page,
  PageHeader,
  Row,
} from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { Braces, Plus } from "lucide-react"
import { useState } from "react"
import { schemaHref } from "../../shared/data.ts"
import { DataMessages } from "../../shared/dataMessages.ts"
import { client, schemasAtom } from "./client.ts"
import { NameDialog } from "./NameDialog.tsx"

/** The shapes the project names. */
export const SchemasPage = () => {
  const t = useT(DataMessages)
  const { state, retry } = useLoadable(schemasAtom)
  const [naming, setNaming] = useState(false)
  const { run, pending } = useRun(client.mutation("SaveSchema"))
  const add = (
    <Button variant="primary" icon={Plus} onClick={() => setNaming(true)}>
      {t("newSchema")}
    </Button>
  )
  return (
    <Page
      header={
        <PageHeader
          title={t("schemas")}
          documentTitle={t("schemas")}
          description={t("schemasHint")}
          actions={add}
        />
      }
    >
      <AsyncContent
        state={state}
        skeleton={<ListSkeleton />}
        errorTitle={t("schemasUnreadable")}
        onRetry={retry}
        isEmpty={({ schemas, problems }) => schemas.length + problems.length === 0}
        empty={
          <EmptyState
            icon={Braces}
            title={t("noSchema")}
            description={t("noSchemaHint")}
            primary={add}
          />
        }
      >
        {({ schemas, problems }) => (
          <div className="flex flex-col gap-4">
            <FileProblems problems={problems} />
            <List
              aria-label={t("schemas")}
              items={schemas}
              getKey={({ name }) => name}
              renderRow={({ name, fields }) => (
                <Row
                  href={schemaHref(name)}
                  leading={<Braces aria-hidden className="size-4 text-tertiary" />}
                  title={name}
                  meta={[
                    t("countFields", { count: fields.length }),
                    fields
                      .slice(0, 6)
                      .map((field) => field.name)
                      .join(", "),
                  ].filter(Boolean)}
                />
              )}
            />
          </div>
        )}
      </AsyncContent>
      {naming ? (
        <NameDialog
          title={t("newSchema")}
          help={t("schemaNameHint")}
          pending={pending}
          onClose={() => setNaming(false)}
          onCreate={async (name) => {
            const done = await run({ payload: { name, fields: [], was: null } })
            if (done !== null) navigate(schemaHref(name))
          }}
        />
      ) : null}
    </Page>
  )
}
