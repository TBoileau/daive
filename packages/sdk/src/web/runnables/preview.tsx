import { Badge, PreviewCard, Step, Steps, Tagline } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { FileText, Rocket } from "lucide-react"
import { RunnableMessages } from "./messages.ts"
import type { RunnableEditor, Written } from "./useRunnableEditor.tsx"

const Names = ({ of }: { readonly of: ReadonlyArray<string> }) => (
  <span className="mt-1 flex flex-wrap gap-1">
    {of.map((name) => (
      <Tagline key={name}>{name}</Tagline>
    ))}
  </span>
)

/** What starting it will do, as it is written now. */
export const AtLaunch = <A extends Written>({
  editor: { value, items },
  runs,
}: {
  readonly editor: RunnableEditor<A>
  /** What its kind runs, and on what: `opus`. */
  readonly runs: { readonly title: string; readonly tags: ReadonlyArray<string> }
}) => {
  const t = useT(RunnableMessages)
  const { inputs, outputs, actions, tool } = value
  return (
    <PreviewCard title={t("atLaunch")} icon={Rocket}>
      <Steps>
        <Step number={1} title={t("fromWhere")}>
          {items === null ? t("fromHere") : t("fromItems", { items })}
          {tool === null ? null : ` ${t("fromClaude")}`}
        </Step>
        <Step number={2} title={t("inputs")} muted={inputs.length === 0}>
          {inputs.length === 0 ? (
            t("asksNothing")
          ) : (
            <Names of={inputs.map(({ name, label }) => label ?? name)} />
          )}
        </Step>
        <Step number={3} title={runs.title} muted={value.source.trim() === ""}>
          <Names
            of={[
              ...runs.tags,
              ...(actions.length === 0 ? [] : [t("countActions", { count: actions.length })]),
            ]}
          />
        </Step>
        <Step number={4} title={t("outputs")} muted={outputs.length === 0}>
          {outputs.length === 0 ? (
            t("givesNothing")
          ) : (
            <Names of={outputs.map(({ name, label }) => label ?? name)} />
          )}
        </Step>
      </Steps>
    </PreviewCard>
  )
}

/** The file it is kept in, and what saving does to it. */
export const FileCard = ({
  file,
  state,
}: {
  readonly file: string
  readonly state?: "new" | "changed" | "same"
}) => {
  const t = useT(RunnableMessages)
  return (
    <PreviewCard title={t("file")} icon={FileText}>
      <div className="flex items-start gap-2">
        <span className="min-w-0 flex-1 break-all font-mono text-mono-sm text-secondary">
          {file}
        </span>
        {state === undefined ? null : (
          <Badge tone={state === "new" ? "success" : state === "changed" ? "warning" : "neutral"}>
            {t(`file_${state}`)}
          </Badge>
        )}
      </div>
    </PreviewCard>
  )
}
