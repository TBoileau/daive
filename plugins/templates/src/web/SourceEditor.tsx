import { fieldsOfJsonSchema, type SchemaFields } from "@daive/sdk/schema"
import { abilitiesAtom, schemasAtom, storesAtom, useLoadable } from "@daive/sdk/web"
import { CodeEditor, EditorBar, TsEditor } from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { useMemo } from "react"
import { fieldsIn } from "../shared/catalog.ts"
import { namesIn } from "../shared/fill.ts"
import { TemplatesMessages } from "../shared/messages.ts"
import type { ListedTemplate } from "../shared/template.ts"
import { type ActionInputs, PROPS_MODULE, propsModule } from "../shared/types.ts"
import { reactTypesAtom } from "./client.ts"

/** A view knows the browser it is drawn in, which the scripts of Daive do not. */
const BROWSER = [
  {
    path: "/browser.d.ts",
    content: '/// <reference lib="dom" />\n/// <reference lib="dom.iterable" />',
  },
]

interface SourceEditorProps {
  readonly template: ListedTemplate
  readonly onChange: (source: string) => void
  readonly onSave: () => void
}

/** The code, on the whole height it is given. */
export const SourceEditor = (props: SourceEditorProps) =>
  props.template.kind === "view" ? <ViewEditor {...props} /> : <TextEditor {...props} />

const TextEditor = ({ template, onChange }: SourceEditorProps) => {
  const t = useT(TemplatesMessages)
  const fields = useFieldsOf(template)
  const { value: named } = useLoadable(schemasAtom)
  const names = useMemo(() => namesIn(fields, named ?? {}), [fields, named])
  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-4">
      <CodeEditor
        aria-label={t("code")}
        minLines={24}
        placeholders={names}
        header={<EditorBar file={template.file} hint={t("textEditorHint")} />}
        value={template.source}
        onChange={onChange}
      />
    </div>
  )
}

/** What its code is given: what it says itself, or what it reads of the stores. */
const useFieldsOf = ({ catalog, fields }: ListedTemplate): SchemaFields => {
  const text = useText()
  const { value: stores } = useLoadable(storesAtom)
  return useMemo(
    () => (catalog === null ? fields : fieldsIn(catalog, stores ?? [], text)),
    [catalog, fields, stores, text],
  )
}

const inputOf = (schema: unknown): SchemaFields | null => {
  try {
    return fieldsOfJsonSchema(schema)
  } catch {
    // Not everything an action may take can be said so.
    return null
  }
}

/** What the actions it has a button for take; `null` for one that a script fills. */
const useActionsOf = ({ catalog }: ListedTemplate): ActionInputs | null => {
  const { value: known } = useLoadable(abilitiesAtom)
  const ids = catalog?.actions
  return useMemo(
    () =>
      ids === undefined
        ? null
        : Object.fromEntries(
            (known?.actions ?? [])
              .filter(({ id }) => ids.includes(id))
              .map(({ id, input }) => [id, inputOf(input)]),
          ),
    [ids, known],
  )
}

const ViewEditor = ({ template, onChange, onSave }: SourceEditorProps) => {
  const { file, source } = template
  const fields = useFieldsOf(template)
  const actions = useActionsOf(template)
  const t = useT(TemplatesMessages)
  const { value: react } = useLoadable(reactTypesAtom)
  const { value: named } = useLoadable(schemasAtom)
  const libraries = useMemo(
    () => [
      ...(react ?? []),
      {
        specifier: PROPS_MODULE,
        path: "/template-props.ts",
        content: propsModule(fields, named ?? {}, actions),
      },
    ],
    [react, fields, named, actions],
  )
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <EditorBar file={file} hint={t("editorHint")} />
      <TsEditor
        aria-label={t("code")}
        className="min-h-0 flex-1"
        path={`/${file}`}
        libraries={libraries}
        files={BROWSER}
        commands={[{ keys: "Mod+S", run: onSave }]}
        value={source}
        onChange={onChange}
      />
    </div>
  )
}
