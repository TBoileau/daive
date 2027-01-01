import type { PageProps } from "@daive/sdk/contracts/ui"
import { useLoadable, useRun } from "@daive/sdk/web"
import {
  AsyncContent,
  Avatar,
  Banner,
  Button,
  Card,
  Chip,
  DataList,
  EmptyState,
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
import { ExternalLink, MessageSquare, Pencil } from "lucide-react"
import { useState } from "react"
import type { Issue, IssueComment, IssuePatch, IssueTarget, Priority } from "../shared/issue.ts"
import { IssuesMessages } from "../shared/messages.ts"
import { client } from "./client.ts"
import { IssueStateBadge, stateIcon, usePriorityOptions } from "./look.tsx"

const issueAtom = Atom.family((id: string) => client.query("ReadIssue", { id }))

export const IssuePage = ({ params }: PageProps) => {
  const t = useT(IssuesMessages)
  const text = useText()
  const id = params.id ?? ""
  const { state, retry } = useLoadable(issueAtom(id))
  const update = useRun(client.mutation("UpdateIssue"))
  const [editing, setEditing] = useState(false)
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
              description={issue.key}
              documentTitle={`${issue.key} ${issue.title}`}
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
                </>
              }
            />
          }
          aside={<Details issue={issue} target={live?.target ?? null} onChange={patch} />}
        >
          <div className="flex flex-col gap-8">
            {problem === null ? null : (
              <Banner tone="warning">
                {t("sourceFails", { source: text(source), reason: text(problem) })}
              </Banner>
            )}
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
            {live === null ? null : <Comments id={id} comments={live.comments} />}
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
  const save = () => onSave({ title, body })
  return (
    <Form onSubmit={save} aria-label={t("edit")}>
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

const Comments = ({
  id,
  comments,
}: {
  readonly id: string
  readonly comments: ReadonlyArray<IssueComment>
}) => {
  const t = useT(IssuesMessages)
  const comment = useRun(client.mutation("CommentIssue"))
  const [body, setBody] = useState("")
  const send = async () => {
    if (body.trim() === "") return
    if ((await comment.run({ payload: { id, body } })) !== null) setBody("")
  }
  return (
    <Section title={t("comments")} count={comments.length}>
      <div className="flex flex-col gap-3">
        {comments.length === 0 ? (
          <EmptyState size="inline" icon={MessageSquare} description={t("noComment")} />
        ) : (
          comments.map(({ id: key, author, body: said, at }) => (
            <Card key={key}>
              <div className="mb-2 flex items-center gap-2 text-small text-secondary">
                <Avatar size="sm" name={author} labelled={false} />
                <span className="font-medium text-primary">{author}</span>
                <RelativeTime at={at} />
              </div>
              <Markdown source={said} />
            </Card>
          ))
        )}
        <Form onSubmit={send} aria-label={t("commentPlaceholder")}>
          <Textarea
            aria-label={t("commentPlaceholder")}
            placeholder={t("commentPlaceholder")}
            autosize={{ minRows: 3, maxRows: 12 }}
            value={body}
            onChange={(event) => setBody(event.target.value)}
          />
          <div className="flex justify-end">
            <Button type="submit" pending={comment.pending} disabled={body.trim() === ""}>
              {t("send")}
            </Button>
          </div>
        </Form>
      </div>
    </Section>
  )
}
