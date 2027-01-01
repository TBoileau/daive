import { AsyncContent, ListSkeleton } from "@daive/ui"
import type { ReactNode } from "react"
import type { useLoadable } from "./query.ts"

/** The one thing a page is about, among all that are read at once. */
export const Found = <All, One>({
  from: { state, retry },
  errorTitle,
  find,
  missing,
  fill,
  children,
}: {
  readonly from: Pick<ReturnType<typeof useLoadable<All, unknown>>, "state" | "retry">
  readonly errorTitle: ReactNode
  readonly find: (all: All) => One | undefined
  /** What is shown when there is no such thing. */
  readonly missing: ReactNode
  /** For a page declared with the layout `fill`. */
  readonly fill?: boolean
  /** With a `key`: another one starts afresh. */
  readonly children: (one: One) => ReactNode
}) => (
  <AsyncContent
    state={state}
    skeleton={<ListSkeleton />}
    errorTitle={errorTitle}
    onRetry={retry}
    fill={fill}
  >
    {(all) => {
      const one = find(all)
      return one === undefined ? missing : children(one)
    }}
  </AsyncContent>
)
