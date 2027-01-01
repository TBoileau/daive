import { schemasAtom, useLoadable } from "@daive/sdk/web"
import { CodeEditor, EditorBar, TsEditor } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { useMemo } from "react"
import { namesIn } from "../shared/fill.ts"
import { TemplatesMessages } from "../shared/messages.ts"
import type { ListedTemplate } from "../shared/template.ts"
import { PROPS_MODULE, propsModule } from "../shared/types.ts"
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

export const SourceEditor = ({ template, onChange, onSave }: SourceEditorProps) => {
  const t = useT(TemplatesMessages)
  const { kind, file, fields, source } = template
  const { value: named = {} } = useLoadable(schemasAtom)
  const names = useMemo(() => namesIn(fields, named), [fields, named])
  return kind === "view" ? (
    <ViewEditor template={template} onChange={onChange} onSave={onSave} />
  ) : (
    <CodeEditor
      aria-label={t("code")}
      minLines={24}
      placeholders={names}
      header={<EditorBar file={file} hint={t("textEditorHint")} />}
      value={source}
      onChange={onChange}
    />
  )
}

const ViewEditor = ({
  template: { file, fields, source },
  onChange,
  onSave,
}: SourceEditorProps) => {
  const t = useT(TemplatesMessages)
  const { value: react } = useLoadable(reactTypesAtom)
  const { value: named } = useLoadable(schemasAtom)
  const libraries = useMemo(
    () => [
      ...(react ?? []),
      {
        specifier: PROPS_MODULE,
        path: "/template-props.ts",
        content: propsModule(fields, named ?? {}),
      },
    ],
    [react, fields, named],
  )
  return (
    <div className="overflow-hidden rounded-xl border border-default">
      <EditorBar file={file} hint={t("editorHint")} />
      <TsEditor
        aria-label={t("code")}
        className="h-[clamp(320px,calc(100vh-440px),720px)]"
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
