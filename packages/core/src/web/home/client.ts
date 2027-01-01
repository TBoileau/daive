import { useLoadable, useRun } from "@daive/sdk/web"
import { WORK } from "@daive/sdk/work"
import { HOME } from "../../shared/home.ts"
import { coreClient } from "../client.ts"
import { client } from "../work/client.ts"

export const waitingAtom = coreClient.query("ListWaiting", undefined)

/** What is on it depends on the templates there are, until I change it. */
const homeAtom = client.query("ReadHome", undefined, { reactivityKeys: [HOME, WORK] })

/** My home page, and what is done to it. */
export const useHome = () => {
  const { run: setInputs, pending: saving } = useRun(client.mutation("ChangeOnHome"))
  const { run: arrange } = useRun(client.mutation("ArrangeHome"))
  const { run: takeOff } = useRun(client.mutation("TakeOffHome"))
  const { run: putBack } = useRun(client.mutation("PutBackOnHome"))
  const { run: reset } = useRun(client.mutation("ResetHome"))
  return { ...useLoadable(homeAtom), setInputs, saving, arrange, takeOff, putBack, reset }
}
