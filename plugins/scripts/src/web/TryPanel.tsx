import type { Text } from "@daive/sdk/i18n"
import { type NamedSchemas, readerOf } from "@daive/sdk/schema"
import { descriptorsOf, filledIn, schemasAtom, useLoadable, useRun } from "@daive/sdk/web"
import { Banner, Button, CodeBlock, SchemaFields } from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { Result } from "effect"
import { Play } from "lucide-react"
import { type Ref, useImperativeHandle, useState } from "react"
import { ScriptsMessages } from "../shared/messages.ts"
import type { Script } from "../shared/script.ts"
import { client } from "./client.ts"

export interface TryHandle {
  readonly run: () => void
}

const NO_SCHEMAS: NamedSchemas = {}

/** Runs the script beside its code, and shows there what it gives. */
export const TryPanel = ({
  id,
  value,
  items,
  save,
  ref,
}: {
  readonly id: string
  readonly value: Script
  /** What it must be started from; it can be tried without. */
  readonly items: string | null
  /** What runs is what is saved. */
  readonly save: () => Promise<boolean>
  readonly ref: Ref<TryHandle>
}) => {
  const t = useT(ScriptsMessages)
  const { value: schemas = NO_SCHEMAS } = useLoadable(schemasAtom)
  const tried = useRun(client.mutation("TryScript"))
  const [values, setValues] = useState<Readonly<Record<string, unknown>>>({})
  const [last, setLast] = useState<NonNullable<Awaited<ReturnType<typeof tried.run>>> | null>(null)
  const { inputs } = value
  const drawn = descriptorsOf(inputs, schemas)
  const given = filledIn(inputs, values, drawn)
  const read = readerOf(inputs, schemas)(given)
  const disabledReason =
    items !== null ? t("tryOn", { items }) : Result.isFailure(read) ? t("missingInput") : undefined
  const run = async () => {
    if (disabledReason !== undefined || Result.isFailure(read) || tried.pending) return
    if (!(await save())) return
    setLast(null)
    setLast(await tried.run({ payload: { id, inputs: read.success } }))
  }
  useImperativeHandle(ref, () => ({ run: () => void run() }))
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
      <p className="text-small text-secondary">{t("tryHint")}</p>
      {inputs.length === 0 || items !== null ? null : (
        <SchemaFields
          fields={drawn}
          values={values}
          onChange={(field, next) => setValues((now) => ({ ...now, [field]: next }))}
        />
      )}
      <div>
        <Button
          variant="primary"
          icon={Play}
          pending={tried.pending}
          disabledReason={disabledReason}
          onClick={() => void run()}
        >
          {t("trySaved")}
        </Button>
      </div>
      {last === null ? null : <Outcome {...last.value} />}
    </div>
  )
}

const Outcome = ({
  href,
  gave,
  problem,
}: {
  readonly href: string
  readonly gave: unknown
  readonly problem: Text | null
}) => {
  const t = useT(ScriptsMessages)
  const text = useText()
  const title = gave === null ? t("gaveNothing") : t("gave")
  return (
    <div className="flex flex-col gap-3">
      <Banner
        tone={problem === null ? "success" : "danger"}
        actions={
          <Button size="sm" href={href}>
            {t("seeRun")}
          </Button>
        }
      >
        {problem === null ? title : t("failed", { problem: text(problem) })}
      </Banner>
      {problem !== null || gave === null ? null : (
        <CodeBlock language="json" code={JSON.stringify(gave, null, 2)} />
      )}
    </div>
  )
}
