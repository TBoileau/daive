import type { SchemaFields } from "@daive/sdk/schema"
import { readValue } from "@daive/sdk/schema"
import { navigate, schemasAtom, useLoadable } from "@daive/sdk/web"
import { Banner, SandboxFrame, toast } from "@daive/ui"
import { Markdown } from "@daive/ui/content"
import { useT, useText } from "@daive/ui/i18n/react"
import { Option, Result, Schema } from "effect"
import { useMemo, useState } from "react"
import { fill, unknownName } from "../shared/fill.ts"
import { TemplatesMessages } from "../shared/messages.ts"
import type { Template } from "../shared/template.ts"
import { drawnAtom } from "./client.ts"
import { Asked, type ToView } from "./frame/messages.ts"
import { useTheme } from "./theme.ts"

export type Inputs = Extract<typeof Asked.Type, { type: "run" }>["inputs"]

export interface TemplateViewProps {
  readonly template: Pick<Template, "name" | "kind" | "source" | "fields">
  /** `null`: nothing gave it yet. Keep it stable: another object is given again. */
  readonly data: unknown
  readonly running?: boolean
  /** What the view starts; nothing when it is only looked at. */
  readonly onRun?: ((inputs: Inputs) => void) | undefined
}

/** A template with data in it, once they are what it takes. */
export const TemplateView = ({ template, data, ...rest }: TemplateViewProps) => {
  const t = useT(TemplatesMessages)
  const { value: named } = useLoadable(schemasAtom)
  const problem = useMemo(
    () => (data === null ? null : problemIn(template.fields, data, named)),
    [template.fields, data, named],
  )
  if (problem !== null) return <Banner tone="danger">{t("dataWrong", { reason: problem })}</Banner>
  return template.kind === "view" ? (
    <View template={template} data={data} {...rest} />
  ) : data === null ? null : (
    <Written template={template} data={data} />
  )
}

/** Why `data` is not what `fields` describe. */
const problemIn = (
  fields: SchemaFields,
  data: unknown,
  named: Parameters<typeof readValue>[2] = {},
) => {
  const read = readValue(fields, data, named)
  return Result.isFailure(read) ? read.failure.message : null
}

const Written = ({ template: { source, fields }, data }: TemplateViewProps) => {
  const t = useT(TemplatesMessages)
  const { value: named } = useLoadable(schemasAtom)
  const made = useMemo(() => {
    try {
      const name = unknownName(source, fields, named)
      return { text: fill(source, data), name, problem: null }
    } catch (error) {
      return { text: "", name: null, problem: error instanceof Error ? error.message : "" }
    }
  }, [source, fields, named, data])
  const problem = made.name === null ? made.problem : t("unknownName", { name: made.name })
  return (
    <div className="flex min-w-0 flex-col gap-4">
      {problem === null ? null : <Banner tone="danger">{problem}</Banner>}
      <Markdown source={made.text} variant="docs" />
    </div>
  )
}

const View = ({ template: { name, source }, data, running = false, onRun }: TemplateViewProps) => {
  const t = useT(TemplatesMessages)
  const text = useText()
  const theme = useTheme()
  const { value, state } = useLoadable(drawnAtom(source))
  // While I write, what it showed last stays.
  const [shown, setShown] = useState<string | null>(null)
  const html = value?.html ?? shown
  if (html !== shown) setShown(html)
  const given = useMemo<ToView>(() => ({ props: { data, running }, theme }), [data, running, theme])
  const problem = state._tag === "Failed" ? state.error : value?.problem && text(value.problem)

  const onMessage = (said: unknown) => {
    const asked = Schema.decodeUnknownOption(Asked)(said)
    if (Option.isNone(asked)) return
    // Its code is not trusted to say that I clicked: the frame around it does.
    const isMine = asked.value.clicked
    if (isMine && asked.value.type === "open") navigate(asked.value.href)
    else if (asked.value.type === "open" || onRun === undefined) return
    else if (isMine) onRun(asked.value.inputs)
    else toast({ tone: "warning", title: t("notByItself") })
  }
  return (
    <div className="flex min-w-0 flex-col gap-4">
      {problem ? (
        <Banner tone="danger">
          <span className="font-mono text-mono-sm break-words whitespace-pre-wrap">{problem}</span>
        </Banner>
      ) : null}
      {html === null ? null : (
        <SandboxFrame
          title={name}
          html={html}
          data={given}
          onMessage={onMessage}
          // The scheme of its document: with another one, it is painted over a plain color.
          className="[color-scheme:light]"
        />
      )}
    </div>
  )
}
