import { AsyncResult, Atom } from "effect/reactivity"
import type { NavBadge } from "../contracts/ui/index.ts"
import { Failure } from "../plugin/index.ts"

/** How many there are, beside an entry of the navigation; a mark when that could not be read. */
export const countBadge = <A, E>(
  atom: Atom.Atom<AsyncResult.AsyncResult<A, E>>,
  count: (value: A) => number,
  tone: NavBadge["tone"] = "neutral",
): Atom.Atom<NavBadge | null> =>
  Atom.make((get) =>
    AsyncResult.match(get(atom), {
      onInitial: () => null,
      onSuccess: ({ value }) => {
        const counted = count(value)
        // Nothing waits when there is nothing.
        return { count: counted, tone: counted === 0 ? "neutral" : tone }
      },
      onFailure: ({ cause }) => ({ count: 0, tone, unreadable: Failure.reasonOf(cause) }),
    }),
  )
