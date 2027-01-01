import type { PageProps } from "@daive/sdk/contracts/ui"
import {
  FileCard,
  Found,
  hasRoomBeside,
  RunnableActions,
  RunnableIcon,
  useLoadable,
  useRun,
  useRunnableEditor,
  useRunnableSections,
  Workbench,
  WorkbenchForm,
  WorkList,
} from "@daive/sdk/web"
import {
  Badge,
  Banner,
  Button,
  EmptyState,
  FormSection,
  Menu,
  SegmentedControl,
  SplitPane,
  type TsDiagnostic,
  type TsEditorHandle,
  toast,
} from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import {
  ArrowLeftRight,
  Code,
  FlaskConical,
  History,
  PanelRight,
  Puzzle,
  Rocket,
  SquareFunction,
  SquareTerminal,
  Tag,
} from "lucide-react"
import { type ReactNode, useMemo, useRef, useState } from "react"
import { EXAMPLES } from "../shared/examples.ts"
import { newLineIn, takingEdit } from "../shared/insert.ts"
import { ScriptsMessages } from "../shared/messages.ts"
import {
  NEW_SCRIPT,
  SCRIPT,
  SCRIPTS_HREF,
  type Script,
  type ScriptFile,
  scriptHref,
} from "../shared/script.ts"
import { CodePane } from "./CodePane.tsx"
import { client, scriptsAtom } from "./client.ts"
import { FunctionsPanel, type Inserted } from "./FunctionsPanel.tsx"
import { NameScript } from "./NameScript.tsx"
import { type TryHandle, TryPanel } from "./TryPanel.tsx"

export const NewScriptPage = () => <Editor saved={null} />

/** A script: its code, and what it may do. */
export const ScriptPage = ({ params }: PageProps) => {
  const t = useT(ScriptsMessages)
  return (
    <Found
      fill
      from={useLoadable(scriptsAtom)}
      errorTitle={t("unreadable")}
      find={({ found }) => found.find(({ id }) => id === params.id)}
      missing={<EmptyState icon={SquareTerminal} title={t("unknown")} />}
    >
      {(script) => <Editor key={script.id} saved={script} />}
    </Found>
  )
}

type Panel = "functions" | "try"

const Editor = ({ saved }: { readonly saved: ScriptFile | null }) => {
  const t = useT(ScriptsMessages)
  const text = useText()
  const { value: all } = useLoadable(scriptsAtom)
  const save = useRun(client.mutation("SaveScript"))
  const remove = useRun(client.mutation("RemoveScript"))
  const [tab, setTab] = useState("code")
  const [panel, setPanel] = useState<Panel | null>(() => (hasRoomBeside() ? "functions" : null))
  const [errors, setErrors] = useState<ReadonlyArray<TsDiagnostic>>([])
  const [naming, setNaming] = useState(false)
  const trying = useRef<TryHandle>(null)
  const code = useRef<TsEditorHandle>(null)
  /** Whether I put the caret somewhere: it is at the very start before. */
  const isPlaced = useRef(false)
  const editor = useRunnableEditor<Script>({
    ...{ kind: SCRIPT, listHref: SCRIPTS_HREF, hrefOf: scriptHref, saved, initial: NEW_SCRIPT },
    save: {
      pending: save.pending,
      run: async (id, was, script) =>
        (await save.run({ payload: { id, was, script } }))?.value ?? null,
    },
    remove: async (id) => (await remove.run({ payload: { id } })) !== null,
    missing: ({ source }) => (source.trim() === "" ? t("needsCode") : undefined),
  })
  const { value, change, dirty } = editor
  const sections = useRunnableSections(editor)
  const file = saved?.file ?? "daive/scripts/new.ts"
  const others = useMemo(() => (all?.found ?? []).filter((one) => one.file !== file), [all, file])
  const isUnnamed = saved === null && value.name.trim() === ""
  // The name is asked for last, in a dialog, once nothing else is missing.
  const disabledReason = isUnnamed ? editor.reasonWith({ name: "-" }) : editor.disabledReason
  const onSave = () => {
    if (isUnnamed) setNaming(disabledReason === undefined)
    else void editor.save()
  }
  const onTry = () => {
    setTab("code")
    setPanel("try")
    trying.current?.run()
  }
  const insert = ({ snippet, takes, action }: Inserted) => {
    if (code.current === null) return
    const taking = takingEdit(value.source, takes)
    const line = isPlaced.current ? null : newLineIn(value.source)
    if (line === null && !isPlaced.current) {
      toast({ title: t("placeFirst") })
      return
    }
    // The last one first: it moves only what comes after it.
    if (line !== null) {
      code.current.replace(line.offset, 0, "  \n")
      code.current.reveal(line.line, 3)
    }
    if (taking !== null) code.current.replace(taking.offset, taking.length, taking.text)
    code.current.insertSnippet(snippet)
    if (action !== undefined && !value.actions.includes(action)) {
      change({ actions: [...value.actions, action] })
    }
  }
  const problems = (...ids: ReadonlyArray<keyof typeof sections>) => {
    const has = ids.some((id) => typeof sections[id].status === "object")
    return has
      ? {
          badge: (
            <Badge tone="danger">
              <span aria-hidden>!</span>
              <span className="sr-only">{t("toFix")}</span>
            </Badge>
          ),
        }
      : {}
  }
  const cards = (...ids: ReadonlyArray<keyof typeof sections>): ReactNode =>
    ids.map((id) => <FormSection key={id} {...sections[id]} variant="step" />)
  return (
    <Workbench
      breadcrumb={[{ label: t("scripts"), href: SCRIPTS_HREF }]}
      leading={<RunnableIcon {...value} fallback={SquareTerminal} label={t("script")} size={28} />}
      title={value.name || t("add")}
      documentTitle={saved?.name ?? t("add")}
      status={
        value.tool === null ? undefined : (
          <Badge tone="info">{t("toolNamed", { name: value.tool.name })}</Badge>
        )
      }
      tab={tab}
      onTab={setTab}
      tabs={[
        {
          ...{ value: "code", label: t("code"), icon: Code },
          ...(errors.length === 0 ? {} : { badge: <Badge tone="danger">{errors.length}</Badge> }),
        },
        { value: "identity", label: t("tabIdentity"), icon: Tag, ...problems("identity") },
        {
          ...{ value: "data", label: t("tabData"), icon: ArrowLeftRight },
          ...problems("inputs", "outputs"),
        },
        { value: "launch", label: t("tabLaunch"), icon: Rocket, ...problems("on") },
        { value: "may", label: t("tabMay"), icon: Puzzle, ...problems("tool") },
        ...(saved === null ? [] : [{ value: "runs", label: t("runs"), icon: History }]),
      ]}
      dirty={dirty}
      pending={editor.pending}
      disabledReason={disabledReason}
      createLabel={saved === null ? t("create") : undefined}
      onSave={onSave}
      onDiscard={() => {
        isPlaced.current = false
        editor.discard()
      }}
      actions={<RunnableActions editor={editor} />}
    >
      {/* Hidden rather than gone: what was typed can still be undone. */}
      <div
        role="tabpanel"
        aria-label={t("code")}
        className={tab === "code" ? "flex min-h-0 min-w-0 flex-1 flex-col" : "hidden"}
      >
        {saved?.neverAlone ? (
          <div className="px-3 pb-3">
            <Banner tone="warning">{text(saved.neverAlone)}</Banner>
          </div>
        ) : null}
        <SplitPane
          id="scripts.code"
          className="min-h-0 flex-1 border-t border-subtle"
          cover={640}
          panes={[
            {
              id: "code",
              default: "fill",
              min: 320,
              children: (
                <CodePane
                  editor={code}
                  onPlace={() => {
                    isPlaced.current = true
                  }}
                  file={file}
                  value={value}
                  others={others}
                  errors={errors}
                  onErrors={setErrors}
                  onChange={(source) => change({ source })}
                  onSave={onSave}
                  onTry={onTry}
                  tools={
                    <>
                      {saved === null && isUntouched(value) ? (
                        <StartFrom
                          onPick={(script) => {
                            isPlaced.current = false
                            change(script)
                          }}
                        />
                      ) : null}
                      {panel === null ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          icon={PanelRight}
                          onClick={() => setPanel("functions")}
                        >
                          {t("functions")}
                        </Button>
                      ) : null}
                    </>
                  }
                />
              ),
            },
            {
              id: "panel",
              label: t("functions"),
              default: 340,
              min: 260,
              max: 620,
              ...(panel === null ? { collapsed: 0 } : {}),
              children: (
                <aside className={panel === null ? "hidden" : "flex h-full min-h-0 flex-col"}>
                  <div className="flex h-10 shrink-0 items-center gap-2 border-b border-subtle px-2">
                    <SegmentedControl<Panel>
                      size="sm"
                      aria-label={t("panel")}
                      value={panel ?? "functions"}
                      onChange={setPanel}
                      options={[
                        { value: "functions", label: t("functions"), icon: SquareFunction },
                        { value: "try", label: t("try"), icon: FlaskConical },
                      ]}
                    />
                    <Button
                      className="ml-auto"
                      size="sm"
                      variant="ghost"
                      onClick={() => setPanel(null)}
                    >
                      {t("hide")}
                    </Button>
                  </div>
                  {panel !== "try" ? (
                    <FunctionsPanel value={value} onInsert={insert} />
                  ) : saved === null ? (
                    <p className="p-4 text-body text-tertiary">{t("createFirst")}</p>
                  ) : null}
                  {saved === null ? null : (
                    <div className={panel === "try" ? "flex min-h-0 flex-1 flex-col" : "hidden"}>
                      <TryPanel
                        ref={trying}
                        id={saved.id}
                        value={value}
                        items={editor.items}
                        save={() => editor.save()}
                      />
                    </div>
                  )}
                </aside>
              ),
            },
          ]}
        />
      </div>
      <WorkbenchForm label={t("tabIdentity")} shown={tab === "identity"}>
        {cards("identity", "look")}
        <FileCard
          /* Its name is chosen as it is saved: another may have the same. */
          file={saved?.file ?? "daive/scripts/"}
          state={saved === null ? "new" : dirty ? "changed" : "same"}
        />
      </WorkbenchForm>
      <WorkbenchForm label={t("tabData")} shown={tab === "data"}>
        {cards("inputs", "outputs")}
      </WorkbenchForm>
      <WorkbenchForm label={t("tabLaunch")} shown={tab === "launch"}>
        {cards("on")}
      </WorkbenchForm>
      <WorkbenchForm label={t("tabMay")} shown={tab === "may"}>
        {cards("actions", "tool")}
      </WorkbenchForm>
      {saved !== null && tab === "runs" ? (
        <WorkbenchForm label={t("runs")} shown>
          <WorkList of={{ runnable: { kind: SCRIPT, id: saved.id } }} aria-label={t("runs")} />
        </WorkbenchForm>
      ) : null}
      {naming ? (
        <NameScript
          pending={editor.pending}
          onClose={() => setNaming(false)}
          onName={(name) => {
            change({ name })
            void editor.save({ name })
          }}
        />
      ) : null}
      {editor.launcher}
    </Workbench>
  )
}

/** Whether an example would take the place of nothing I wrote. */
const isUntouched = ({ source, inputs, outputs }: Script) =>
  [NEW_SCRIPT, ...EXAMPLES.map(({ script }) => ({ inputs: [], outputs: [], ...script }))].some(
    (one) =>
      JSON.stringify([one.source, one.inputs, one.outputs]) ===
      JSON.stringify([source, inputs, outputs]),
  )

const StartFrom = ({ onPick }: { readonly onPick: (script: Partial<Script>) => void }) => {
  const t = useT(ScriptsMessages)
  return (
    <Menu
      align="end"
      width="wide"
      trigger={
        <Button size="sm" variant="ghost">
          {t("startFrom")}
        </Button>
      }
      items={EXAMPLES.map(({ id, script }) => ({
        key: id,
        label: t(`example_${id}`),
        description: t(`example_${id}Hint`),
        onSelect: () => onPick({ inputs: [], outputs: [], ...script }),
      }))}
    />
  )
}
