import type { TemplateGiven } from "@daive/sdk/contracts/ui"
import { TemplateBox, useLoadable, useRun, workspacesAtom } from "@daive/sdk/web"
import {
  AsyncContent,
  actionIconOf,
  ConfirmDialog,
  IconButton,
  List,
  ListSkeleton,
  Row,
  Section,
} from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { GitBranch, Trash2 } from "lucide-react"
import { useState } from "react"
import { type Worktree, workspaceHref } from "../../shared/work.ts"
import { WorkMessages } from "../../shared/workMessages.ts"
import { client, worktreesAtom } from "./client.ts"

/** The copies of a repository that runs and sessions work in. */
export const Worktrees = ({ workspace }: { readonly workspace: string }) => {
  const t = useT(WorkMessages)
  const { state, value, retry } = useLoadable(worktreesAtom(workspace))
  return (
    <Section title={t("worktreesOf")} count={value?.length} description={t("worktreesOfHint")}>
      <AsyncContent
        state={state}
        skeleton={<ListSkeleton rows={2} />}
        errorTitle={t("worktreesUnreadable")}
        onRetry={retry}
        isEmpty={(all) => all.length === 0}
        empty={<p className="text-body text-tertiary">{t("noWorktree")}</p>}
      >
        {(all) => <WorktreeList workspace={workspace} worktrees={all} />}
      </AsyncContent>
    </Section>
  )
}

/** The same, wherever they are shown. */
export const WorktreesTemplate = ({
  template,
  inputs: { workspace },
}: TemplateGiven<{ readonly workspace: string }>) => {
  const t = useT(WorkMessages)
  const { state, value, retry } = useLoadable(worktreesAtom(workspace))
  const { value: known } = useLoadable(workspacesAtom)
  return (
    <TemplateBox
      title={known?.workspaces.find(({ id }) => id === workspace)?.name ?? t("worktreesOf")}
      icon={actionIconOf(template.icon)}
      count={value?.length}
      href={workspaceHref(workspace)}
      padding="none"
      state={state}
      errorTitle={t("worktreesUnreadable")}
      onRetry={retry}
      isEmpty={(all) => all.length === 0}
      empty={t("noWorktree")}
    >
      {(all) => <WorktreeList workspace={workspace} worktrees={all} variant="plain" />}
    </TemplateBox>
  )
}

const WorktreeList = ({
  workspace,
  worktrees,
  variant,
}: {
  readonly workspace: string
  readonly worktrees: ReadonlyArray<Worktree>
  readonly variant?: "plain"
}) => {
  const t = useT(WorkMessages)
  const { run } = useRun(client.mutation("RemoveWorktree"))
  const [removed, setRemoved] = useState<Worktree | null>(null)
  const nameOf = ({ branch, path }: Worktree) => branch ?? path
  return (
    <>
      <List
        aria-label={t("worktreesOf")}
        items={worktrees}
        variant={variant}
        getKey={({ path }) => path}
        renderRow={(one) => (
          <Row
            leading={<GitBranch aria-hidden className="size-4 text-tertiary" />}
            title={nameOf(one)}
            meta={[
              t("changedFiles", { count: one.changed }),
              <span key="path" className="font-mono text-mono">
                {one.path}
              </span>,
            ]}
            controls={
              <IconButton
                icon={Trash2}
                size="sm"
                label={t("removeWorktree")}
                onClick={() => setRemoved(one)}
              />
            }
          />
        )}
      />
      <ConfirmDialog
        open={removed !== null}
        onOpenChange={() => setRemoved(null)}
        tone="danger"
        title={removed === null ? "" : t("removeWorktreeTitle", { branch: nameOf(removed) })}
        body={
          removed === null ? null : (
            <>
              <p>{t("removeWorktreeBody")}</p>
              {removed.changed === 0 ? null : (
                <p className="text-danger">
                  {t("removeWorktreeLoses", { count: removed.changed })}
                </p>
              )}
            </>
          )
        }
        confirmLabel={t("remove")}
        onConfirm={async () => {
          if (removed === null) return
          const { path, changed } = removed
          await run({ payload: { id: workspace, path, force: changed > 0 } })
        }}
      />
    </>
  )
}
