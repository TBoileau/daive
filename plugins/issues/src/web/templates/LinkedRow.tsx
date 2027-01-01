import { Row, StatusBadge } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import type { LucideIcon } from "@daive/ui/types"
import type { Issue, Linked } from "../../shared/issue.ts"
import { issueHref } from "../../shared/issue.ts"
import { IssuesMessages } from "../../shared/messages.ts"
import { IssueStateBadge, stateIcon } from "../look.tsx"

/** Something an issue is tied to: on its page here when Daive reads it, else where it lives. */
export const LinkedRow = ({
  linked: { key, title, over, url },
  known,
  icon: Icon,
}: {
  readonly linked: Linked
  readonly known?: Issue | undefined
  readonly icon?: LucideIcon | undefined
}) => {
  const t = useT(IssuesMessages)
  return (
    <Row
      href={known === undefined ? url : issueHref(known.id)}
      chevron={known === undefined ? "external" : "page"}
      leading={Icon === undefined ? undefined : <Icon aria-hidden className="size-4" />}
      title={title}
      titleHint={title}
      meta={key}
      badges={
        known !== undefined ? (
          <IssueStateBadge state={known.state} />
        ) : over === null ? undefined : (
          <StatusBadge
            tone={over ? "success" : "neutral"}
            icon={stateIcon(over ? "done" : "todo")}
            label={t(over ? "done" : "isOpen")}
          />
        )
      }
    />
  )
}
