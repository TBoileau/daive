import type { TemplateGiven } from "@daive/sdk/contracts/ui"
import type { DrawnContent } from "@daive/sdk/plugin"
import { descriptorsOf, filledIn, TemplateBox } from "@daive/sdk/web"
import { actionIconOf, Button, Loadable, SchemaFields } from "@daive/ui"
import { Generic } from "@daive/ui/content"
import { useT, useText } from "@daive/ui/i18n/react"
import { Send } from "lucide-react"
import { type ReactNode, use, useMemo, useState } from "react"
import { TemplateMessages } from "../../shared/templateMessages.ts"
import { momentOf } from "./momentOf.ts"
import { SayContext } from "./say.ts"

type Drawn = TemplateGiven<{ readonly title: string; readonly content: DrawnContent }>

/** Plain data, as Claude gave it. What I pick or fill in goes back to the session. */
export const Drawing = ({ template, inputs: { title, content } }: Drawn) => {
  const text = useText()
  const name = title || text(template.name)
  return (
    <TemplateBox
      title={name}
      icon={actionIconOf(template.icon)}
      state={Loadable.ready(content)}
      errorTitle=""
      padding={content.type === "list" ? "none" : "md"}
    >
      {(content) => <Content title={name} content={content} />}
    </TemplateBox>
  )
}

const Content = ({
  title,
  content,
}: {
  readonly title: string
  readonly content: DrawnContent
}) => {
  const t = useT(TemplateMessages)
  const say = use(SayContext)
  const { answer, pending, said } = useAnswer()
  if (content.type === "form") return <Form title={title} content={content} />
  if (content.type === "deadline") {
    const at = momentOf(content.at)
    return at === null ? (
      <p className="text-body text-tertiary">{t("noDate")}</p>
    ) : (
      <Generic content={{ ...content, at }} label={title} />
    )
  }
  return (
    <div className="flex flex-col gap-3">
      <Generic
        content={content}
        label={title}
        onChoose={
          content.type !== "comparison" || say === null || pending || said !== null
            ? undefined
            : (index) => void answer(t("choose", { name: content.choices[index]?.name ?? "" }))
        }
      />
      {said === null ? null : <Said>{said}</Said>}
    </div>
  )
}

/** Answers in the session, once: what was not heard can be sent again. */
const useAnswer = () => {
  const say = use(SayContext)
  const [pending, setPending] = useState(false)
  const [said, setSaid] = useState<string | null>(null)
  const answer = async (text: string) => {
    if (say === null || pending) return
    setPending(true)
    const isHeard = await say(text)
    setPending(false)
    if (isHeard) setSaid(text)
  }
  return { answer, pending, said }
}

/** It takes the place of the button I pressed: the focus goes to it. */
const Said = ({ children }: { readonly children: ReactNode }) => (
  <p ref={focused} role="status" tabIndex={-1} className="text-body text-secondary outline-none">
    {children}
  </p>
)
const focused = (node: HTMLElement | null) => node?.focus()

/** As one reads it in a message: a text as it is, the rest as JSON. */
const written = (value: unknown) => (typeof value === "string" ? value : JSON.stringify(value))

const Form = ({
  title,
  content: { fields, submit },
}: {
  readonly title: string
  readonly content: Extract<DrawnContent, { readonly type: "form" }>
}) => {
  const t = useT(TemplateMessages)
  const say = use(SayContext)
  const drawn = useMemo(() => descriptorsOf(fields), [fields])
  const [values, setValues] = useState<Readonly<Record<string, unknown>>>({})
  const { answer, pending, said } = useAnswer()
  const filled = filledIn(fields, values, drawn)
  const missing = fields.find(({ name, required }) => required && filled[name] === undefined)
  if (said !== null) return <Said>{t("sent")}</Said>
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (say === null || missing !== undefined) return
        void answer(
          [
            t("answered", { title }),
            ...fields
              .filter(({ name }) => filled[name] !== undefined)
              .map(({ name, label }) => `- ${label ?? name}: ${written(filled[name])}`),
          ].join("\n"),
        )
      }}
    >
      <SchemaFields
        fields={drawn}
        values={values}
        onChange={(name, value) => setValues((before) => ({ ...before, [name]: value }))}
      />
      <Button
        type="submit"
        variant="primary"
        icon={Send}
        pending={pending}
        className="self-start"
        disabledReason={
          say === null
            ? t("onlyInSession")
            : missing === undefined
              ? undefined
              : t("fieldMissing", { field: missing.label ?? missing.name })
        }
      >
        {submit || t("send")}
      </Button>
    </form>
  )
}
