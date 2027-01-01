import type { PageProps } from "@daive/sdk/contracts/ui"
import {
  Comments,
  RunMenu,
  SourceMark,
  SourceProblems,
  useLoadable,
  useRun,
  WorkList,
} from "@daive/sdk/web"
import {
  AsyncContent,
  Avatar,
  Banner,
  Button,
  Chip,
  DataList,
  Field,
  Form,
  GroupLabel,
  Input,
  ListSkeleton,
  Page,
  PageHeader,
  RelativeTime,
  Section,
  Select,
  Switch,
  Textarea,
} from "@daive/ui"
import { Markdown } from "@daive/ui/content"
import { useT, useText } from "@daive/ui/i18n/react"
import { Atom } from "effect/reactivity"
import { ExternalLink, Pencil } from "lucide-react"
import { useState } from "react"
import {
  type Issue,
  type IssuePatch,
  type IssueTarget,
  type Priority,
  titleOf,
} from "../shared/issue.ts"
import { IssuesMessages } from "../shared/messages.ts"
import { issuesStore } from "../shared/store.ts"
import { client } from "./client.ts"
import { IssueStateBadge, stateIcon, usePriorityOptions } from "./look.tsx"

const itemOf = ({ id }: Issue) => ({ store: issuesStore.id, id })
const issueAtom = Atom.family((id: string) => client.query("ReadIssue", { id }))

export const IssuePage = ({ params }: PageProps) => {
  const t = useT(IssuesMessages)
  const text = useText()
  const id = params.id ?? ""
  const { state, retry } = useLoadable(issueAtom(id))
  const update = useRun(client.mutation("UpdateIssue"))
  const comment = useRun(client.mutation("CommentIssue"))
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState("")
  const patch = (change: IssuePatch) => update.run({ payload: { id, patch: change } })
  return (
    <AsyncContent
      state={state}
      skeleton={<ListSkeleton />}
      errorTitle={t("unreadable")}
      onRetry={retry}
    >
      {({ issue, source, live, problem }) => (
        <Page
          header={
            <PageHeader
              size="detail"
              breadcrumb={[{ label: t("issues"), href: "/issues" }]}
              title={issue.title}
              description={
                <span className="inline-flex items-center gap-1.5">
                  <SourceMark source={issue.source} />
                  {issue.key}
                </span>
              }
              documentTitle={titleOf(issue)}
              status={<IssueStateBadge state={issue.state} />}
              actions={
                <>
                  {issue.url === null ? null : (
                    <Button href={issue.url} target="_blank" iconEnd={ExternalLink}>
                      {t("openIn", { source: text(source) })}
                    </Button>
                  )}
                  {editing ? null : (
                    <Button icon={Pencil} onClick={() => setEditing(true)}>
                      {t("edit")}
                    </Button>
                  )}
                  <RunMenu item={{ ...itemOf(issue), title: titleOf(issue) }} />
                </>
              }
            />
          }
          aside={<Details issue={issue} target={live?.target ?? null} onChange={patch} />}
        >
          <div className="flex flex-col gap-8">
            <SourceProblems sources={[{ id: issue.source, name: source, problem, readAt: null }]} />
            {editing ? (
              <IssueEditor
                issue={issue}
                pending={update.pending}
                onCancel={() => setEditing(false)}
                onSave={async (change) => {
                  if ((await patch(change)) !== null) setEditing(false)
                }}
              />
            ) : issue.body.trim() === "" ? (
              <p className="text-body text-tertiary">{t("noBody")}</p>
            ) : (
              <Markdown source={issue.body} variant="docs" />
            )}
            <Section title={t("ran")}>
              <WorkList of={{ item: itemOf(issue) }} aria-label={t("ran")} />
            </Section>
            <Comments
              comments={live?.comments ?? null}
              draft={draft}
              onDraft={setDraft}
              pending={comment.pending}
              onSend={async (body) => (await comment.run({ payload: { id, body } })) !== null}
            />
          </div>
        </Page>
      )}
    </AsyncContent>
  )
}

const IssueEditor = ({
  issue,
  pending,
  onCancel,
  onSave,
}: {
  readonly issue: Issue
  readonly pending: boolean
  readonly onCancel: () => void
  readonly onSave: (patch: IssuePatch) => void
}) => {
  const t = useT(IssuesMessages)
  const [title, setTitle] = useState(issue.title)
  const [body, setBody] = useState(issue.body)
  // What it was when I opened it: only what I changed is sent, others may have changed the rest.
  const [opened] = useState(issue)
  const change: IssuePatch = {
    ...(title === opened.title ? {} : { title }),
    ...(body === opened.body ? {} : { body }),
  }
  const overwrites =
    (change.title !== undefined && issue.title !== opened.title) ||
    (change.body !== undefined && issue.body !== opened.body)
  return (
    <Form onSubmit={() => onSave(change)} aria-label={t("edit")}>
      {overwrites ? <Banner tone="warning">{t("overwrites")}</Banner> : null}
      <Field label={t("title")} required>
        {(ids) => (
          <Input
            id={ids.id}
            aria-describedby={ids.describedBy}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        )}
      </Field>
      <Field label={t("body")}>
        {(ids) => (
          <Textarea
            id={ids.id}
            aria-describedby={ids.describedBy}
            autosize={{ minRows: 8 }}
            value={body}
            onChange={(event) => setBody(event.target.value)}
          />
        )}
      </Field>
      <div className="flex justify-end gap-2">
        <Button onClick={onCancel}>{t("cancel")}</Button>
        <Button type="submit" variant="primary" pending={pending} disabled={title.trim() === ""}>
          {t("save")}
        </Button>
      </div>
    </Form>
  )
}

/** What may be changed in place, then what its source says of it. */
const Details = ({
  issue,
  target,
  onChange,
}: {
  readonly issue: Issue
  readonly target: IssueTarget | null
  readonly onChange: (patch: IssuePatch) => void
}) => {
  const t = useT(IssuesMessages)
  const text = useText()
  const priorities = usePriorityOptions()
  const states = target?.states ?? [issue.state]
  return (
    <div className="flex flex-col gap-4">
      <GroupLabel>{t("details")}</GroupLabel>
      <Field label={t("state")}>
        {(ids) => (
          <Select
            id={ids.id}
            aria-describedby={ids.describedBy}
            className="w-full"
            disabled={target === null}
            value={issue.state.id}
            onChange={(state) => onChange({ state })}
            options={states.map(({ id, name, type }) => ({
              value: id,
              label: name,
              icon: stateIcon(type),
            }))}
          />
        )}
      </Field>
      {target?.priorities ? (
        <Field label={t("priority")}>
          {(ids) => (
            <Select
              id={ids.id}
              aria-describedby={ids.describedBy}
              className="w-full"
              value={String(issue.priority)}
              onChange={(value) => onChange({ priority: Number(value) as Priority })}
              options={priorities}
            />
          )}
        </Field>
      ) : null}
      <Field label={t("toMe")} layout="inline">
        {(ids) => (
          <Switch
            id={ids.id}
            label={t("toMe")}
            labelHidden
            disabled={target === null}
            checked={issue.mine}
            onChange={(mine) => onChange({ mine })}
          />
        )}
      </Field>
      <DataList
        layout="stacked"
        items={[
          ...(issue.assignee === null
            ? []
            : [{ key: t("assignee"), value: <Person {...issue.assignee} /> }]),
          ...(issue.labels.length === 0
            ? []
            : [
                {
                  key: t("labels"),
                  value: (
                    <span className="flex flex-wrap gap-1">
                      {issue.labels.map((label) => (
                        <Chip key={label}>{label}</Chip>
                      ))}
                    </span>
                  ),
                },
              ]),
          ...issue.extras.map(({ label, value, url }) => ({
            key: text(label),
            value:
              url === null ? (
                value
              ) : (
                <a href={url} target="_blank" rel="noreferrer" className="text-accent underline">
                  {value}
                </a>
              ),
          })),
          { key: t("created"), value: <RelativeTime at={issue.createdAt} /> },
          { key: t("updated"), value: <RelativeTime at={issue.updatedAt} /> },
        ]}
      />
    </div>
  )
}

const Person = ({ name, avatar }: NonNullable<Issue["assignee"]>) => (
  <span className="flex items-center gap-2">
    <Avatar size="sm" name={name} src={avatar ?? undefined} labelled={false} />
    {name}
  </span>
)
