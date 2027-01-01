import type { PageProps } from "@daive/sdk/contracts/ui"
import { Found, RunnableEditor, useLoadable, useRun } from "@daive/sdk/web"
import { EmptyState } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { SquareTerminal } from "lucide-react"
import { useMemo, useRef } from "react"
import { ScriptsMessages } from "../shared/messages.ts"
import {
  NEW_SCRIPT,
  SCRIPT,
  SCRIPTS_HREF,
  type Script,
  type ScriptFile,
  scriptHref,
} from "../shared/script.ts"
import { CodeSection } from "./CodeSection.tsx"
import { client, scriptsAtom } from "./client.ts"
import { type TryHandle, TrySection } from "./TrySection.tsx"

export const NewScriptPage = () => <Editor saved={null} />

/** A script: its code, and what it may do. */
export const ScriptPage = ({ params }: PageProps) => {
  const t = useT(ScriptsMessages)
  return (
    <Found
      from={useLoadable(scriptsAtom)}
      errorTitle={t("unreadable")}
      find={({ found }) => found.find(({ id }) => id === params.id)}
      missing={<EmptyState icon={SquareTerminal} title={t("unknown")} />}
    >
      {(script) => <Editor key={script.id} saved={script} />}
    </Found>
  )
}

const Editor = ({ saved }: { readonly saved: ScriptFile | null }) => {
  const t = useT(ScriptsMessages)
  const { value: all } = useLoadable(scriptsAtom)
  const save = useRun(client.mutation("SaveScript"))
  const remove = useRun(client.mutation("RemoveScript"))
  const trying = useRef<TryHandle>(null)
  const file = saved?.file ?? "daive/scripts/new.ts"
  const others = useMemo(() => (all?.found ?? []).filter((one) => one.file !== file), [all, file])
  return (
    <RunnableEditor<Script>
      kind={SCRIPT}
      icon={SquareTerminal}
      words={{ list: t("scripts"), one: t("script"), add: t("add"), create: t("create") }}
      listHref={SCRIPTS_HREF}
      hrefOf={scriptHref}
      saved={saved}
      initial={NEW_SCRIPT}
      save={{
        pending: save.pending,
        run: async (id, was, script) =>
          (await save.run({ payload: { id, was, script } }))?.value ?? null,
      }}
      remove={async (id) => (await remove.run({ payload: { id } })) !== null}
      missing={({ source }) => (source.trim() === "" ? t("needsCode") : undefined)}
    >
      {({ value, change, save: saveIt, items }) => (
        <>
          <CodeSection
            file={file}
            value={value}
            others={others}
            onChange={(source) => change({ source })}
            onSave={() => void saveIt()}
            onTry={() => trying.current?.run()}
          />
          {saved === null ? null : (
            <TrySection ref={trying} id={saved.id} value={value} items={items} save={saveIt} />
          )}
        </>
      )}
    </RunnableEditor>
  )
}
