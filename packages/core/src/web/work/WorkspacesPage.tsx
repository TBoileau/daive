import { useLoadable, workspacesAtom } from "@daive/sdk/web"
import type { Workspace } from "@daive/sdk/work"
import {
  AsyncContent,
  EmptyState,
  List,
  ListSkeleton,
  Page,
  PageHeader,
  Row,
  StatusBadge,
} from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { Folder, FolderGit2, FolderX } from "lucide-react"
import { workspaceHref } from "../../shared/work.ts"
import { WorkMessages } from "../../shared/workMessages.ts"
import { openOf, sessionsAtom } from "../sessions/client.ts"
import { AddWorkspace } from "./AddWorkspace.tsx"

/** The folders work is done in. */
export const WorkspacesPage = () => {
  const t = useT(WorkMessages)
  const { state, retry } = useLoadable(workspacesAtom)
  const { value: sessions = [] } = useLoadable(sessionsAtom)
  const open = openOf(sessions)
  return (
    <Page
      header={
        <PageHeader
          title={t("workspaces")}
          documentTitle={t("workspaces")}
          description={t("workspacesHint")}
          actions={<AddWorkspace />}
        />
      }
    >
      <AsyncContent
        state={state}
        skeleton={<ListSkeleton />}
        errorTitle={t("workspacesUnreadable")}
        onRetry={retry}
        isEmpty={({ workspaces }) => workspaces.length === 0}
        empty={
          <EmptyState
            icon={Folder}
            title={t("noWorkspace")}
            description={t("noWorkspaceHint")}
            primary={<AddWorkspace />}
          />
        }
      >
        {({ workspaces }) => (
          <List
            aria-label={t("workspaces")}
            items={workspaces}
            getKey={({ id }) => id}
            renderRow={(workspace) => {
              const count = open.filter((one) => one.workspace === workspace.id).length
              return (
                <Row
                  href={workspaceHref(workspace.id)}
                  leading={<WorkspaceIcon workspace={workspace} />}
                  title={workspace.name}
                  badges={<Missing workspace={workspace} />}
                  meta={[
                    <span key="path" className="font-mono text-mono">
                      {workspace.path}
                    </span>,
                    t("countRules", { count: workspace.rules.length }),
                    count === 0 ? null : t("countSessions", { count }),
                  ].filter(Boolean)}
                />
              )
            }}
          />
        )}
      </AsyncContent>
    </Page>
  )
}

const WorkspaceIcon = ({ workspace }: { readonly workspace: Workspace }) => {
  const t = useT(WorkMessages)
  const isRepository = workspace.kind === "repository"
  const Icon = isRepository ? FolderGit2 : Folder
  return (
    <Icon
      role="img"
      aria-label={t(isRepository ? "repository" : "plainFolder")}
      className="size-4 text-tertiary"
    />
  )
}

/** Says that the folder of a workspace is not there any more. */
export const Missing = ({ workspace }: { readonly workspace: Workspace }) => {
  const t = useT(WorkMessages)
  return workspace.available ? null : (
    <StatusBadge tone="danger" icon={FolderX} label={t("missingFolder")} />
  )
}
