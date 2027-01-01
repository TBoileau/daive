import type { PageProps } from "@daive/sdk/contracts/ui"
import {
  AtLaunch,
  abilitiesAtom,
  ChoiceList,
  FileCard,
  Found,
  GuidedForm,
  RunnableActions,
  type RunnableEditor,
  RunnableIcon,
  useLoadable,
  useRun,
  useRunnableEditor,
  useRunnableSections,
  WorkList,
} from "@daive/sdk/web"
import {
  Badge,
  Banner,
  CodeEditor,
  EditorBar,
  EmptyState,
  Page,
  PageHeader,
  RadioGroup,
  Tabs,
  Tagline,
} from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { Bot, Cpu, History, Pencil, ScrollText, SquareTerminal } from "lucide-react"
import { useState } from "react"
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
  const save = useRun(client.mutation("SaveAgent"))
  const remove = useRun(client.mutation("RemoveAgent"))
  const [tab, setTab] = useState("edit")
  const editor = useRunnableEditor<Agent>({
    ...{ kind: AGENT, listHref: AGENTS_HREF, hrefOf: agentHref, saved, initial: NEW_AGENT },
    save: {
      pending: save.pending,
      run: async (id, was, agent) =>
        (await save.run({ payload: { id, was, agent } }))?.value ?? null,
    },
    remove: async (id) => (await remove.run({ payload: { id } })) !== null,
    missing: ({ source }) => (source.trim() === "" ? t("needsInstructions") : undefined),
  })
  const { value, dirty } = editor
  const title = value.name || (saved?.name ?? t("add"))
  return (
    <Page
      header={
        <PageHeader
          size="detail"
          breadcrumb={[{ label: t("agents"), href: AGENTS_HREF }]}
          leading={<RunnableIcon {...value} fallback={Bot} label={t("agent")} size={36} />}
          title={title}
          documentTitle={saved?.name ?? t("add")}
          status={
            value.tool === null ? undefined : (
              <Badge tone="info">{t("toolNamed", { name: value.tool.name })}</Badge>
            )
          }
          description={value.description || t("hint")}
          actions={saved === null ? undefined : <RunnableActions editor={editor} />}
          toolbar={
            saved === null ? undefined : (
              <Tabs
                aria-label={title}
                value={tab}
                onChange={setTab}
                items={[
                  { value: "edit", label: t("edit"), icon: Pencil },
                  { value: "runs", label: t("runs"), icon: History },
                ]}
              />
            )
          }
        />
      }
    >
      {saved?.neverAlone ? <Banner tone="warning">{text(saved.neverAlone)}</Banner> : null}
      {saved !== null && tab === "runs" ? (
        <WorkList of={{ runnable: { kind: AGENT, id: saved.id } }} aria-label={t("runs")} />
      ) : null}
      {/* Hidden, it keeps what its fields hold. */}
      <div hidden={tab !== "edit"}>
        <Steps
          editor={editor}
          /* Its name is chosen as it is saved: another may have the same. */
          file={saved?.file ?? "daive/agents/"}
          fileState={saved === null ? "new" : dirty ? "changed" : "same"}
        />
      </div>
      {editor.launcher}
    </Page>
  )
}

const Steps = ({
  editor,
  file,
  fileState,
}: {
  readonly editor: RunnableEditor<Agent>
  readonly file: string
  readonly fileState: "new" | "changed" | "same"
}) => {
  const t = useT(AgentsMessages)
  const text = useText()
  const { value: known } = useLoadable(abilitiesAtom)
  const { identity, look, on, inputs, outputs, actions, tool } = useRunnableSections(editor)
  const { value, change, items } = editor
  const models = [
    { value: BY_DEFAULT, label: t("byDefault") },
    ...(known?.models ?? []),
    // One written by hand: a precise version.
    ...(value.model === null || known?.models.some((one) => one.value === value.model)
      ? []
      : [{ value: value.model, label: value.model }]),
  ]
  const model = models.find((one) => one.value === (value.model ?? BY_DEFAULT))?.label ?? ""
  const named = (fields: Agent["inputs"]) =>
    fields.map(({ name, label = name }) => label).join(", ")
  const may = [
    ...(value.actions.length === 0 ? [] : [t("countActions", { count: value.actions.length })]),
    ...(value.tools.length === 0 ? [] : [t("countTools", { count: value.tools.length })]),
  ]
  return (
    <GuidedForm
      isNew={editor.saved === null}
      createLabel={t("create")}
      closeHref={AGENTS_HREF}
      dirty={editor.dirty}
      pending={editor.pending}
      disabledReason={editor.disabledReason}
      onSave={() => void editor.save()}
      onDiscard={editor.discard}
      aside={
        <>
          <AtLaunch
            editor={editor}
            runs={{
              title: "Claude Code",
              tags: [
                model,
                ...(value.tools.length === 0
                  ? []
                  : [t("countTools", { count: value.tools.length })]),
              ],
            }}
          />
          <FileCard file={file} state={fileState} />
        </>
      }
      steps={[
        {
          id: "identity",
          title: t("stepIdentity"),
          description: t("stepIdentityHint"),
          summary: value.description || value.name,
          sections: [identity, look],
        },
        {
          id: "launch",
          title: t("stepLaunch"),
          description: t("stepLaunchHint"),
          summary: [
            items === null ? t("fromHere") : t("fromItems", { items }),
            value.inputs.length === 0
              ? t("asksNothing")
              : t("asksFor", { names: named(value.inputs) }),
          ].join(" "),
          sections: [on, inputs],
        },
        {
          id: "instructions",
          title: t("instructions"),
          summary: value.source.trim().slice(0, 300),
          sections: [
            {
              id: "instructions",
              icon: ScrollText,
              title: t("instructions"),
              description: t("instructionsHint"),
              status: value.source.trim() === "" ? "pending" : "done",
              children: (
                <>
                  <p className="flex flex-wrap items-center gap-1.5 text-small text-tertiary">
                    {t("isTold")}
                    {[
                      ...(items === null ? [] : [items]),
                      ...value.inputs.map(({ name, label = name }) => label),
                      t("variables"),
                    ].map((one) => (
                      <Tagline key={one}>{one}</Tagline>
                    ))}
                  </p>
                  <CodeEditor
                    aria-label={t("instructions")}
                    value={value.source}
                    placeholder={t("instructionsExample")}
                    placeholders={[]}
                    minLines={18}
                    header={<EditorBar file={file} hint="Markdown" />}
                    onChange={(source) => change({ source })}
                  />
                </>
              ),
            },
          ],
        },
        {
          id: "result",
          title: t("stepResult"),
          summary:
            value.outputs.length === 0
              ? t("givesNothing")
              : t("gives", { names: named(value.outputs) }),
          sections: [outputs],
        },
        {
          id: "model",
          title: t("model"),
          summary: model,
          sections: [
            {
              id: "model",
              icon: Cpu,
              title: t("model"),
              description: t("modelHint"),
              optional: true,
              status: value.model === null ? "empty" : "done",
              children: (
                <RadioGroup
                  variant="cards"
                  columns={3}
                  aria-label={t("model")}
                  value={value.model ?? BY_DEFAULT}
                  options={models}
                  onChange={(next) => change({ model: next === BY_DEFAULT ? null : next })}
                />
              ),
            },
          ],
        },
        {
          id: "may",
          title: t("stepMay"),
          description: t("stepMayHint"),
          summary: may.length === 0 ? t("onlyReads") : may.join(" · "),
          sections: [
            actions,
            {
              id: "tools",
              icon: SquareTerminal,
              title: t("tools"),
              description: t("toolsHint"),
              optional: true,
              status: value.tools.length === 0 ? "empty" : "done",
              children: (
                <ChoiceList
                  aria-label={t("tools")}
                  empty={t("noTool")}
                  value={value.tools}
                  choices={known?.tools.map(({ name, title, group }) => ({
                    value: name,
                    label: name,
                    description: text(title),
                    group: text(group),
                  }))}
                  onChange={(tools) => change({ tools })}
                />
              ),
            },
            tool,
          ],
        },
        { id: "review", title: t("stepReview"), description: t("stepReviewHint") },
      ]}
    />
  )
}
