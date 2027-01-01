import { runnablesAtom, useLoadable } from "@daive/sdk/web"
import type { RunnableRef } from "@daive/sdk/work"

/** What an agent or a script is called; its id when it is gone. */
export const useRunnableName = () => {
  const { value } = useLoadable(runnablesAtom)
  return (ref: RunnableRef) =>
    value?.runnables.find(({ kind, id }) => kind === ref.kind && id === ref.id)?.name ?? ref.id
}
