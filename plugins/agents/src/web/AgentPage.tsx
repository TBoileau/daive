import type { PageProps } from "@daive/sdk/contracts/ui"
import { abilitiesAtom, Found, RunnableEditor, useLoadable, useRun } from "@daive/sdk/web"
import { CodeEditor, Combobox, EditorBar, EmptyState, Field, FormSection, Select } from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { Bot, Cpu, ScrollText } from "lucide-react"
import {
  AGENT,
  AGENTS_HREF,
  type Agent,
  type AgentFile,
  agentHref,
  NEW_AGENT,
} from "../shared/agent.ts"
import { AgentsMessages } from "../shared/messages.ts"
import { agentsAtom, client } from "./client.ts"

export const NewAgentPage = () => <Editor saved={null} />

/** An agent: its instructions, and what it may use. */
export const AgentPage = ({ params }: PageProps) => {
  const t = useT(AgentsMessages)
  return (
    <Found
      from={useLoadable(agentsAtom)}
      errorTitle={t("unreadable")}
      find={({ found }) => found.find(({ id }) => id === params.id)}
      missing={<EmptyState icon={Bot} title={t("unknown")} />}
    >
      {(agent) => <Editor key={agent.id} saved={agent} />}
    </Found>
  )
}

/** A list whose options cannot be empty: no model is called that. */
const BY_DEFAULT = "*"

const Editor = ({ saved }: { readonly saved: AgentFile | null }) => {
  const t = useT(AgentsMessages)
  const text = useText()
  const { value: known } = useLoadable(abilitiesAtom)
  const save = useRun(client.mutation("SaveAgent"))
  const remove = useRun(client.mutation("RemoveAgent"))
  return (
    <RunnableEditor<Agent>
      kind={AGENT}
      icon={Bot}
      words={{ list: t("agents"), one: t("agent"), add: t("add"), create: t("create") }}
      listHref={AGENTS_HREF}
      hrefOf={agentHref}
      saved={saved}
      initial={NEW_AGENT}
      save={{
        pending: save.pending,
        run: async (id, was, agent) =>
          (await save.run({ payload: { id, was, agent } }))?.value ?? null,
      }}
      remove={async (id) => (await remove.run({ payload: { id } })) !== null}
      missing={({ source }) => (source.trim() === "" ? t("needsInstructions") : undefined)}
      abilities={(agent, change) => (
        <Field label={t("tools")} help={t("toolsHint")}>
          {({ id, describedBy }) => (
            <Combobox
              multiple
              id={id}
              aria-describedby={describedBy}
              placeholder={t("pickTools")}
              value={agent.tools}
              options={(known?.tools ?? []).map(({ name, title, group }) => ({
                value: name,
                label: name,
                description: text(title),
                meta: text(group),
              }))}
              onChange={(tools) => change({ tools })}
            />
          )}
        </Field>
      )}
    >
      {({ value, change }) => (
        <>
          <FormSection
            id="instructions"
            variant="step"
            icon={ScrollText}
            title={t("instructions")}
            description={t("instructionsHint")}
          >
            <CodeEditor
              aria-label={t("instructions")}
              value={value.source}
              placeholder={t("instructionsExample")}
              placeholders={[]}
              minLines={12}
              header={<EditorBar file={saved?.file ?? "daive/agents"} hint="Markdown" />}
              onChange={(source) => change({ source })}
            />
          </FormSection>
          <FormSection id="model" variant="step" icon={Cpu} title={t("model")}>
            <Field label={t("model")} help={t("modelHint")}>
              {({ id, describedBy }) => (
                <Select
                  id={id}
                  aria-describedby={describedBy}
                  className="max-w-xs"
                  value={value.model ?? BY_DEFAULT}
                  options={[
                    { value: BY_DEFAULT, label: t("byDefault") },
                    ...(known?.models ?? []),
                    // One written by hand: a precise version.
                    ...(value.model === null ||
                    known?.models.some((one) => one.value === value.model)
                      ? []
                      : [{ value: value.model, label: value.model }]),
                  ]}
                  onChange={(model) => change({ model: model === BY_DEFAULT ? null : model })}
                />
              )}
            </Field>
          </FormSection>
        </>
      )}
    </RunnableEditor>
  )
}
