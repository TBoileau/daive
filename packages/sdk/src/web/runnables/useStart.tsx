import { useText } from "@daive/ui/i18n/react"
import { useState } from "react"
import type { RunnableHead } from "../../work/index.ts"
import { useLoadable } from "../query.ts"
import { storesAtom } from "../work/client.ts"
import { Launcher, type LaunchRequest } from "../work/Launcher.tsx"

type Startable = Pick<RunnableHead, "name" | "inputs" | "on"> & { readonly id: string }

/** Starts one from its own page or its list: one that works on something starts from there. */
export const useStart = (kind: string) => {
  const text = useText()
  const { value: stores = [] } = useLoadable(storesAtom)
  const [request, setRequest] = useState<LaunchRequest | null>(null)
  return {
    /** The names of what it must be started from, or `null`. */
    from: ({ on }: Pick<Startable, "on">) =>
      on.length === 0
        ? null
        : on
            .map((id) => stores.find((store) => store.id === id))
            .map((store, index) => (store === undefined ? on[index] : text(store.name)))
            .join(", "),
    start: ({ id, name, inputs }: Startable) =>
      setRequest({ target: { type: "runnable", kind, id }, name, inputs, item: null }),
    launcher: <Launcher request={request} onClose={() => setRequest(null)} />,
  }
}
