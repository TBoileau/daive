import { List, RelativeTime, Row, StateMark } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import type { ItemRef, RunnableRef } from "../../work/index.ts"
import { SdkMessages } from "../messages.ts"
import { useLoadable } from "../query.ts"
import { workOfAtom } from "./client.ts"

export interface WorkListProps {
  /** What was worked on, or what worked. */
  readonly of: { readonly item: ItemRef } | { readonly runnable: RunnableRef }
  readonly "aria-label": string
}

/** What ran on an item, or what an agent or a script did: the runs and the sessions, last first. */
export const WorkList = ({ of, ...aria }: WorkListProps) => {
  const t = useT(SdkMessages)
  const { value, state } = useLoadable(workOfAtom({ item: null, runnable: null, ...of }))
  if (value === undefined) {
    return state._tag === "Failed" ? <p className="text-body text-danger">{state.error}</p> : null
  }
  return value.length === 0 ? (
    <p className="text-body text-tertiary">{t("nothingRan")}</p>
  ) : (
    <List
      {...aria}
      items={value}
      getKey={({ href }) => href}
      renderRow={({ href, title, state: now, at, item, branch }) => (
        <Row
          href={href}
          leading={<StateMark state={now} iconOnly />}
          title={title}
          // On the page of the item, it is said already.
          meta={["item" in of ? null : item?.title, branch].filter(Boolean)}
          trailing={<RelativeTime at={at} />}
        />
      )}
    />
  )
}
