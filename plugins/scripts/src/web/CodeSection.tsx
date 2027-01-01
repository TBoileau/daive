import source from "@daive/sdk/script?raw"
import { abilitiesAtom, schemasAtom, useLoadable } from "@daive/sdk/web"
import { EditorBar, FormSection, type TsDiagnostic, TsEditor, type TsEditorHandle } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { SquareTerminal } from "lucide-react"
import { useMemo, useRef, useState } from "react"
import { ScriptsMessages } from "../shared/messages.ts"
import type { Script, ScriptFile } from "../shared/script.ts"
import { declarationsOf, NODE_TYPES } from "../shared/typesOf.ts"

/** Where the editor finds what `@daive/sdk/script` is: nothing of the project is called that. */
const LIBRARIES = [
  { specifier: "@daive/sdk/script", path: "/node_modules/@daive/sdk/script.ts", content: source },
]

/** The code, checked and completed with what the script takes, gives and may do. */
export const CodeSection = ({
  file,
  value,
  others,
  onChange,
  onSave,
  onTry,
}: {
  readonly file: string
  readonly value: Script
  /** What it may import. */
  readonly others: ReadonlyArray<Pick<ScriptFile, "file" | "source">>
  readonly onChange: (source: string) => void
  readonly onSave: () => void
  readonly onTry: () => void
}) => {
  const t = useT(ScriptsMessages)
  const { value: known } = useLoadable(abilitiesAtom)
  const { value: named } = useLoadable(schemasAtom)
  const [found, setFound] = useState<ReadonlyArray<TsDiagnostic>>([])
  const editor = useRef<TsEditorHandle>(null)
  const { inputs, outputs, actions } = value
  const files = useMemo(
    () => [
      { path: "/daive/node.d.ts", content: NODE_TYPES },
      {
        path: "/daive/this-script.d.ts",
        content: declarationsOf({ inputs, outputs, actions }, named ?? {}, known?.actions ?? []),
      },
      ...others.map((one) => ({ path: `/${one.file}`, content: one.source })),
    ],
    [inputs, outputs, actions, named, known, others],
  )
  const errors = found.filter(({ severity }) => severity === "error")
  const [first] = errors
  return (
    <FormSection
      id="code"
      variant="step"
      icon={SquareTerminal}
      title={t("code")}
      description={t("codeHint")}
    >
      <div className="overflow-hidden rounded-lg border border-default">
        <EditorBar file={file} hint={t("shortcuts")} />
        <TsEditor
          ref={editor}
          aria-label={t("code")}
          className="h-96"
          path={`/${file}`}
          value={value.source}
          libraries={LIBRARIES}
          files={files}
          onChange={onChange}
          onDiagnostics={setFound}
          commands={[
            { keys: "Mod+S", run: onSave },
            { keys: "Mod+Enter", run: onTry },
          ]}
        />
      </div>
      {first === undefined ? null : (
        <p className="text-small text-warning">
          {t("problems", { count: errors.length })}
          {" · "}
          <button
            type="button"
            className="text-left underline-offset-2 hover:underline"
            onClick={() => editor.current?.reveal(first.line, first.column)}
          >
            {t("problemAt", { line: first.line, problem: first.message })}
          </button>
        </p>
      )}
    </FormSection>
  )
}
