import {
  Avatar,
  Chip,
  DataList,
  Field,
  GroupLabel,
  RelativeTime,
  Select,
  type SelectProps,
  Switch,
} from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import type { Issue, IssuePatch, IssueTarget, Priority } from "../shared/issue.ts"
import { IssuesMessages } from "../shared/messages.ts"
import { stateIcon, usePriorityOptions } from "./look.tsx"

interface Changes {
  readonly issue: Issue
  readonly target: IssueTarget | null
  readonly onChange: (patch: IssuePatch) => void
}

/** What may be changed in place, then what its source says of it. */
export const Details = ({ issue, target, onChange }: Changes) => {
  const t = useT(IssuesMessages)
  const text = useText()
  const priorities = usePriorityOptions()
  return (
    <div className="flex flex-col gap-4">
      <GroupLabel>{t("details")}</GroupLabel>
      <Field label={t("state")}>
        {(ids) => (
          <StateSelect
            id={ids.id}
            aria-describedby={ids.describedBy}
            className="w-full"
            issue={issue}
            target={target}
            onChange={onChange}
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

/** The states it may have where it lives; its own alone while that is not known. */
export const StateSelect = ({
  issue,
  target,
  onChange,
  ...props
}: Changes & Omit<SelectProps<string>, "value" | "options" | "onChange">) => (
  <Select
    {...props}
    disabled={target === null}
    value={issue.state.id}
    onChange={(state) => onChange({ state })}
    options={(target?.states ?? [issue.state]).map(({ id, name, type }) => ({
      value: id,
      label: name,
      icon: stateIcon(type),
    }))}
  />
)

export const Person = ({ name, avatar }: NonNullable<Issue["assignee"]>) => (
  <span className="flex items-center gap-2">
    <Avatar size="sm" name={name} src={avatar ?? undefined} labelled={false} />
    {name}
  </span>
)
