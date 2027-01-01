import { FileProblems, useLoadable, useRun } from "@daive/sdk/web"
import {
  AsyncContent,
  Button,
  ConfirmDialog,
  EmptyState,
  IconButton,
  List,
  ListSkeleton,
  Page,
  PageHeader,
  Row,
} from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { Pencil, Plus, Trash2, Variable as VariableIcon } from "lucide-react"
import { useState } from "react"
import { DataMessages } from "../../shared/dataMessages.ts"
import { client, variablesAtom } from "./client.ts"
import { type NamedVariable, VariableDialog } from "./VariableDialog.tsx"

const shortOf = ({ value }: NamedVariable) => {
  const text = typeof value === "string" ? value : JSON.stringify(value)
  return text.length > 120 ? `${text.slice(0, 120)}…` : text
}

/** The values the project names. */
export const VariablesPage = () => {
  const t = useT(DataMessages)
  const { state, retry } = useLoadable(variablesAtom)
  const [edited, setEdited] = useState<NamedVariable | "new" | null>(null)
  const [removed, setRemoved] = useState<string | null>(null)
  const { run } = useRun(client.mutation("RemoveVariable"))
  const add = (
    <Button variant="primary" icon={Plus} onClick={() => setEdited("new")}>
      {t("newVariable")}
    </Button>
  )
  return (
    <Page
      header={
        <PageHeader
          title={t("variables")}
          documentTitle={t("variables")}
          description={t("variablesHint")}
          actions={add}
        />
      }
    >
      <AsyncContent
        state={state}
        skeleton={<ListSkeleton />}
        errorTitle={t("variablesUnreadable")}
        onRetry={retry}
        isEmpty={({ variables, problems }) => variables.length + problems.length === 0}
        empty={
          <EmptyState
            icon={VariableIcon}
            title={t("noVariable")}
            description={t("noVariableHint")}
            primary={add}
          />
        }
      >
        {({ variables, problems }) => (
          <div className="flex flex-col gap-4">
            <FileProblems problems={problems} />
            <List
              aria-label={t("variables")}
              items={variables}
              getKey={({ name }) => name}
              renderRow={(variable) => (
                <Row
                  onClick={() => setEdited(variable)}
                  leading={<VariableIcon aria-hidden className="size-4 text-tertiary" />}
                  title={variable.name}
                  meta={[
                    <span key="value" className="font-mono text-mono">
                      {shortOf(variable)}
                    </span>,
                    variable.help,
                  ].filter(Boolean)}
                  controls={
                    <>
                      <IconButton
                        icon={Pencil}
                        size="sm"
                        label={t("editVariable", { name: variable.name })}
                        onClick={() => setEdited(variable)}
                      />
                      <IconButton
                        icon={Trash2}
                        size="sm"
                        label={t("removeTitle", { name: variable.name })}
                        onClick={() => setRemoved(variable.name)}
                      />
                    </>
                  }
                />
              )}
            />
          </div>
        )}
      </AsyncContent>
      {edited === null ? null : (
        <VariableDialog
          variable={edited === "new" ? null : edited}
          onClose={() => setEdited(null)}
        />
      )}
      <ConfirmDialog
        open={removed !== null}
        onOpenChange={() => setRemoved(null)}
        tone="danger"
        title={t("removeTitle", { name: removed ?? "" })}
        body={t("removeBody")}
        confirmLabel={t("remove")}
        onConfirm={async () => {
          if (removed !== null) await run({ payload: { name: removed } })
        }}
      />
    </Page>
  )
}
