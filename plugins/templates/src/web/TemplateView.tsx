import type { SchemaFields } from "@daive/sdk/schema"
import { readValue } from "@daive/sdk/schema"
import { navigate, schemasAtom, useLoadable } from "@daive/sdk/web"
import { Banner, SandboxFrame, toast } from "@daive/ui"
import { Markdown } from "@daive/ui/content"
import { useT, useText } from "@daive/ui/i18n/react"
import { Option, Result, Schema } from "effect"
import { useEffect, useMemo, useRef, useState } from "react"
import { fill, unknownName } from "../shared/fill.ts"
import { TemplatesMessages } from "../shared/messages.ts"
import type { Template } from "../shared/template.ts"
import { drawnAtom } from "./client.ts"
import { Asked, type ToView } from "./frame/messages.ts"
import { useTheme } from "./theme.ts"

export type Inputs = Extract<typeof Asked.Type, { type: "run" }>["inputs"]

export interface TemplateViewProps {
  readonly template: Pick<Template, "name" | "kind" | "source" | "fields" | "catalog">
  /** `null`: nothing gave it yet. Keep it stable: another object is given again. */
  readonly data: unknown
  readonly running?: boolean
  /** How many of the actions it asked for were done. */
  readonly done?: number
  /** What the view starts; nothing when it is only looked at. */
  readonly onRun?: ((inputs: Inputs) => void) | undefined
  /** What an action the view asks for goes through. */
  readonly onAct?: ((action: string, input: Schema.Json) => void) | undefined
}

/** A template with data in it, once they are what it takes. */
export const TemplateView = ({ template, data, ...rest }: TemplateViewProps) => {
  const t = useT(TemplatesMessages)
  const { value: named } = useLoadable(schemasAtom)
  const problem = useMemo(
    () =>
      // What the stores give was made from the same fields.
      data === null || template.catalog !== null ? null : problemIn(template.fields, data, named),
    [template.catalog, template.fields, data, named],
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

/** A page of Daive, such as that of an item. */
const ownPage = (href: string) => (href.startsWith("/") ? href : null)

/**
 * Keeps closed the links to elsewhere that are not in `source` as they are: one made with data would
 * take them away, and one of a title was written by someone else. `null`: all are open.
 */
const useOwnLinks = (source: string | null) => {
  const t = useT(TemplatesMessages)
  const holder = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const element = holder.current
    if (element === null || source === null) return
    const onOpen = (event: MouseEvent) => {
      const href = (event.target as Element).closest("a")?.getAttribute("href") ?? ""
      if (!/^https?:/i.test(href) || source.includes(href)) return
      event.preventDefault()
      event.stopPropagation()
      toast({ tone: "warning", title: t("linkMade") })
    }
    const kinds = ["click", "auxclick"] as const
    for (const kind of kinds) element.addEventListener(kind, onOpen, true)
    return () => {
      for (const kind of kinds) element.removeEventListener(kind, onOpen, true)
    }
  }, [source, t])
  return holder
}

const Written = ({ template: { source, fields, catalog }, data }: TemplateViewProps) => {
  const t = useT(TemplatesMessages)
  const { value: named } = useLoadable(schemasAtom)
  const made = useMemo(() => {
    try {
      const name = unknownName(source, fields, named)
      return { text: fill(source, data, { plain: catalog !== null }), name, problem: null }
    } catch (error) {
      return { text: "", name: null, problem: error instanceof Error ? error.message : "" }
    }
  }, [source, fields, catalog, named, data])
  const problem = made.name === null ? made.problem : t("unknownName", { name: made.name })
  const holder = useOwnLinks(catalog === null ? null : source)
  return (
    <div ref={holder} className="flex min-w-0 flex-col gap-4">
      {problem === null ? null : <Banner tone="danger">{problem}</Banner>}
      <Markdown source={made.text} variant="docs" resolveLink={ownPage} />
    </div>
  )
}

const View = ({
  template: { name, source },
  data,
  running = false,
  done = 0,
  onRun,
  onAct,
}: TemplateViewProps) => {
  const t = useT(TemplatesMessages)
  const text = useText()
  const theme = useTheme()
  const { value, state } = useLoadable(drawnAtom(source))
  // While I write, what it showed last stays.
  const [shown, setShown] = useState<string | null>(null)
  const html = value?.html ?? shown
  if (html !== shown) setShown(html)
  const given = useMemo<ToView>(
    () => ({ props: { data, running, done }, theme }),
    [data, running, done, theme],
  )
  const problem = state._tag === "Failed" ? state.error : value?.problem && text(value.problem)

  const onMessage = (said: unknown) => {
    const asked = Schema.decodeUnknownOption(Asked)(said)
    if (Option.isNone(asked)) return
    // Its code is not trusted to say that I clicked: the frame around it does.
    const { clicked: isMine, ...one } = asked.value
    if (one.type === "open") {
      if (isMine) navigate(one.href)
      return
    }
    const answer = one.type === "run" ? onRun : onAct
    if (answer === undefined) return
    if (!isMine) toast({ tone: "warning", title: t("notByItself") })
    else if (one.type === "run") onRun?.(one.inputs)
    else onAct?.(one.action, one.input)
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
