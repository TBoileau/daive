import { refsOf } from "@daive/sdk/schema"
import {
  FieldChips,
  FileProblems,
  hasWords,
  navigate,
  runnablesAtom,
  typesOf,
  useFilters,
  useLoadable,
  useRun,
} from "@daive/sdk/web"
import {
  AsyncContent,
  Button,
  EmptyState,
  List,
  ListSkeleton,
  Page,
  PageHeader,
  Row,
  SearchField,
} from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { Braces, Plus, SearchX } from "lucide-react"
import { useState } from "react"
import { schemaHref } from "../../shared/data.ts"
import { DataMessages } from "../../shared/dataMessages.ts"
import { eventsAtom } from "../automations/client.ts"
import { client, schemasAtom } from "./client.ts"
import { NameDialog } from "./NameDialog.tsx"

const shownIn = (query: URLSearchParams) => ({ search: query.get("search") ?? "" })

/** The shapes the project names. */
export const SchemasPage = () => {
  const t = useT(DataMessages)
  const { state, value: read, retry } = useLoadable(schemasAtom)
  const { value: known } = useLoadable(eventsAtom)
  const { value: work } = useLoadable(runnablesAtom)
  const [{ search }, filter] = useFilters(shownIn)
  const users = [
    ...(read?.schemas ?? []).map(({ fields }) => refsOf(fields)),
    ...(known?.custom ?? []).map(({ data }) => refsOf(data)),
    ...(work?.runnables ?? []).map(({ inputs, outputs }) => refsOf([...inputs, ...outputs])),
  ]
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
          toolbar={
            read === undefined || read.schemas.length === 0 ? undefined : (
              <SearchField
                pageSearch
                className="w-64!"
                value={search}
                onChange={(words) => filter({ search: words })}
                placeholder={t("searchSchemas")}
              />
            )
          }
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
        {({ schemas, problems }) => {
          const shown = schemas.filter(({ name, fields }) =>
            hasWords([name, ...fields.flatMap((one) => [one.name, one.label ?? ""])], search),
          )
          return (
            <div className="flex flex-col gap-4">
              <FileProblems problems={problems} />
              {shown.length === 0 && schemas.length > 0 ? (
                <EmptyState
                  size="section"
                  icon={SearchX}
                  title={t("noSchemaMatch")}
                  description={t("noSchemaMatchHint")}
                />
              ) : (
                <List
                  aria-label={t("schemas")}
                  items={shown}
                  getKey={({ name }) => name}
                  renderRow={({ name, fields }) => {
                    const used = users.filter((refs) => refs.includes(name)).length
                    return (
                      <Row
                        href={schemaHref(name)}
                        leading={<Braces aria-hidden className="size-4 text-tertiary" />}
                        title={name}
                        meta={t("countFields", { count: fields.length })}
                        details={<FieldChips fields={typesOf(fields)} most={8} />}
                        trailing={used === 0 ? undefined : t("usedTimes", { count: used })}
                      />
                    )
                  }}
                />
              )}
            </div>
          )
        }}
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
