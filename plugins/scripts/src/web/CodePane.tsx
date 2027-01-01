import source from "@daive/sdk/script?raw"
import { abilitiesAtom, schemasAtom, useLoadable } from "@daive/sdk/web"
import { Button, type TsDiagnostic, TsEditor, type TsEditorHandle } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { CircleX, FileCode } from "lucide-react"
import { type ReactNode, type RefObject, useMemo } from "react"
import { ScriptsMessages } from "../shared/messages.ts"
import type { Script, ScriptFile } from "../shared/script.ts"
import { declarationsOf, NODE_TYPES } from "../shared/typesOf.ts"

/** Where the editor finds what `@daive/sdk/script` is: nothing of the project is called that. */
const LIBRARIES = [
  { specifier: "@daive/sdk/script", path: "/node_modules/@daive/sdk/script.ts", content: source },
]

/** The code, checked and completed with what the script takes, gives and may do. */
export const CodePane = ({
  editor,
  onPlace,
  file,
  value,
  others,
  errors,
  onErrors,
  onChange,
  onSave,
  onTry,
  tools,
}: {
  readonly editor: RefObject<TsEditorHandle | null>
  /** I am in the code. */
  readonly onPlace: () => void
  readonly file: string
  readonly value: Script
  /** What it may import. */
  readonly others: ReadonlyArray<Pick<ScriptFile, "file" | "source">>
  readonly errors: ReadonlyArray<TsDiagnostic>
  readonly onErrors: (errors: ReadonlyArray<TsDiagnostic>) => void
  readonly onChange: (source: string) => void
  readonly onSave: () => void
  readonly onTry: () => void
  /** On the right of the name of the file. */
  readonly tools: ReactNode
}) => {
  const t = useT(ScriptsMessages)
  const { value: known } = useLoadable(abilitiesAtom)
  const { value: named } = useLoadable(schemasAtom)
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
  const [first] = errors
  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col">
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-subtle px-3">
        <FileCode aria-hidden className="size-3.5 shrink-0 text-tertiary" />
        <span className="min-w-0 truncate font-mono text-mono-sm text-primary">{file}</span>
        <span className="ml-auto" />
        {tools}
      </div>
      <TsEditor
        ref={editor}
        aria-label={t("code")}
        className="min-h-0 flex-1"
        path={`/${file}`}
        value={value.source}
        libraries={LIBRARIES}
        files={files}
        onChange={onChange}
        onFocus={onPlace}
        onDiagnostics={(found) => onErrors(found.filter(({ severity }) => severity === "error"))}
        commands={[
          { keys: "Mod+S", run: onSave },
          { keys: "Mod+Enter", run: onTry },
        ]}
      />
      <div className="flex h-9 shrink-0 items-center gap-2 border-t border-subtle px-3 text-small">
        {first === undefined ? // Not "no problem": nothing says when the code has been checked.
        null : (
          <>
            <CircleX aria-hidden className="size-3.5 shrink-0 text-danger" />
            <Button
              variant="link"
              size="sm"
              className="min-w-0 px-0"
              onClick={() => editor.current?.reveal(first.line, first.column)}
            >
              <span className="truncate">
                {t("problemAt", { line: first.line, problem: first.message })}
              </span>
            </Button>
          </>
        )}
        <span className="ml-auto shrink-0 pl-3 text-tertiary">{t("shortcuts")}</span>
      </div>
    </div>
  )
}
