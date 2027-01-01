import { AsyncContent, ListSkeleton } from "@daive/ui"
import type { ReactNode } from "react"
import type { useLoadable } from "./query.ts"

/** The one thing a page is about, among all that are read at once. */
export const Found = <All, One>({
  from: { state, retry },
  errorTitle,
  find,
  missing,
  children,
}: {
  readonly from: Pick<ReturnType<typeof useLoadable<All, unknown>>, "state" | "retry">
  readonly errorTitle: ReactNode
  readonly find: (all: All) => One | undefined
  /** What is shown when there is no such thing. */
  readonly missing: ReactNode
  /** With a `key`: another one starts afresh. */
  readonly children: (one: One) => ReactNode
}) => (
  <AsyncContent state={state} skeleton={<ListSkeleton />} errorTitle={errorTitle} onRetry={retry}>
    {(all) => {
      const one = find(all)
      return one === undefined ? missing : children(one)
    }}
  </AsyncContent>
)
