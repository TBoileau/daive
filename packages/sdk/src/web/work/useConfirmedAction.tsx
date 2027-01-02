import { CodeBlock, ConfirmDialog, toast } from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import type { Schema } from "effect"
import { type ReactNode, useRef, useState } from "react"
import type { ActionSaid } from "../../work/index.ts"
import { SdkMessages } from "../messages.ts"
import { useRun } from "../query.ts"
import { doActionAtom, sayActionAtom } from "./client.ts"

interface Asked {
  readonly id: string
  readonly input: Schema.Json
}

/** How long what is asked has to be there, in ms: a second click of before it is not an answer. */
const READ_TIME = 500

/**
 * Does an action of a plugin for me, once I said yes to what it is about to do: for what a page
 * shows and cannot be trusted to have asked. `dialog` goes in the page.
 */
export const useConfirmedAction = (): {
  readonly ask: (id: string, input: Schema.Json) => Promise<void>
  readonly pending: boolean
  /** How many were done. */
  readonly done: number
  readonly dialog: ReactNode
} => {
  const t = useT(SdkMessages)
  const text = useText()
  const say = useRun(sayActionAtom)
  const act = useRun(doActionAtom)
  const [asked, setAsked] = useState<(Asked & ActionSaid) | null>(null)
  const [done, setDone] = useState(0)
  // At once, and not at the next render: what I read is never changed for something else.
  const isBusy = useRef(false)
  const triedAt = useRef(0)
  return {
    pending: say.pending || asked !== null,
    done,
    ask: async (id, input) => {
      if (isBusy.current) return
      isBusy.current = true
      const said = await say.run({ payload: { id, input } })
      if (said === null) {
        isBusy.current = false
        return
      }
      triedAt.current = performance.now()
      setAsked({ id, input, ...said.value })
    },
    dialog: (
      <ConfirmDialog
        open={asked !== null}
        onOpenChange={() => {
          setAsked(null)
          isBusy.current = false
        }}
        title={asked === null ? "" : text(asked.title)}
        body={
          asked === null ? null : (
            <div className="flex min-w-0 flex-col gap-3">
              <p>{text(asked.about)}</p>
              <CodeBlock code={JSON.stringify(asked.input, null, 2)} language="json" />
            </div>
          )
        }
        confirmLabel={t("doIt")}
        describeError={() => t("readFirst")}
        onConfirm={async () => {
          if (asked === null) return
          // From the last try: a key that is held down never says yes.
          const since = performance.now() - triedAt.current
          triedAt.current = performance.now()
          if (since < READ_TIME) throw new Error(t("readFirst"))
          const did = await act.run({ payload: { id: asked.id, input: asked.input } })
          if (did === null) return
          setDone((before) => before + 1)
          toast({ tone: "success", title: t(did.value.started ? "actionStarted" : "actionDone") })
        }}
      />
    ),
  }
}
