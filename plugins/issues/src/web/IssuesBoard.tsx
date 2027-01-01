import { SourceMark, useRun } from "@daive/sdk/web"
import { Board } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { useState } from "react"
import {
  type Issue,
  isOpen,
  issueHref,
  STATE_TYPES,
  type StateType,
  titleOf,
} from "../shared/issue.ts"
import { IssuesMessages } from "../shared/messages.ts"
import { client } from "./client.ts"
import { IssuePriority, stateTone } from "./look.tsx"

/** The issues by state. A card dropped in a column is moved in its source. */
export const IssuesBoard = ({
  issues,
  closed,
}: {
  readonly issues: ReadonlyArray<Issue>
  /** With the columns of what is over. */
  readonly closed: boolean
}) => {
  const t = useT(IssuesMessages)
  const move = useRun(client.mutation("MoveIssue"))
  // Where I dropped a card, until its source says the same.
  const [dropped, setDropped] = useState<Readonly<Record<string, StateType>>>({})
  const columnOf = ({ id, state }: Issue) => dropped[id] ?? state.type
  const types = STATE_TYPES.filter((type) => closed || isOpen(type))
  const onMove = async (id: string, to: StateType) => {
    setDropped((all) => ({ ...all, [id]: to }))
    await move.run({ payload: { id, to } })
    setDropped(({ [id]: _, ...rest }) => rest)
  }
  return (
    <Board
      aria-label={t("issues")}
      columns={types.map((type) => ({
        id: type,
        title: t(type),
        tone: stateTone(type),
        items: issues.filter((issue) => columnOf(issue) === type),
      }))}
      getKey={({ id }) => id}
      nameOf={titleOf}
      onMove={(id, { column }) => void onMove(id, column as StateType)}
      renderCard={(issue) => (
        <a href={issueHref(issue.id)} className="flex flex-col gap-1.5">
          <span className="flex items-center gap-1.5 text-small text-tertiary">
            <IssuePriority priority={issue.priority} />
            <SourceMark source={issue.source} />
            {issue.key}
          </span>
          <span className="text-body text-primary">{issue.title}</span>
          {issue.assignee === null ? null : (
            <span className="text-small text-secondary">{issue.assignee.name}</span>
          )}
        </a>
      )}
    />
  )
}
