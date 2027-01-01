import { Loadable, toast } from "@daive/ui"
import { useText } from "@daive/ui/i18n/react"
import { useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react"
import { Cause, Exit, Option } from "effect"
import { AsyncResult, type Atom } from "effect/reactivity"
import { Failure } from "../plugin/index.ts"

/** What an atom that asks the server reads, as `AsyncContent` shows it, and how to ask again. */
export const useLoadable = <A, E>(atom: Atom.Atom<AsyncResult.AsyncResult<A, E>>) => {
  const text = useText()
  const result = useAtomValue(atom)
  const retry = useAtomRefresh(atom)
  const state: Loadable<A> = AsyncResult.match(result, {
    onInitial: () => Loadable.loading,
    onSuccess: ({ value, waiting }) => Loadable.ready(value, waiting),
    onFailure: ({ cause, previousSuccess }) =>
      Loadable.failed(
        text(Failure.reasonOf(cause)),
        previousSuccess._tag === "Some"
          ? { value: previousSuccess.value.value, at: previousSuccess.value.timestamp }
          : undefined,
      ),
  })
  /** What was last read, for what stands outside of `AsyncContent`. */
  const value = Option.getOrUndefined(AsyncResult.value(result))
  return { state, value, retry }
}

/**
 * Runs an atom that changes something on the server. It gives what the server answered, or `null`
 * after a failure, which a toast says: a form then stays open with what was typed.
 */
export const useRun = <A, E, W>(atom: Atom.Writable<AsyncResult.AsyncResult<A, E>, W>) => {
  const text = useText()
  const pending = useAtomValue(atom, (result) => result.waiting)
  const set = useAtomSet(atom, { mode: "promiseExit" })
  const run = async (input: W): Promise<{ readonly value: A } | null> => {
    const exit = await set(input)
    if (Exit.isSuccess(exit)) return { value: exit.value }
    if (!Cause.hasInterruptsOnly(exit.cause)) {
      toast({ tone: "danger", title: text(Failure.reasonOf(exit.cause)) })
    }
    return null
  }
  return { run, pending }
}
