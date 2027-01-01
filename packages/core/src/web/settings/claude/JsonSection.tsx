import { useDraft } from "@daive/sdk/web"
import { CodeField, FormActionBar } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { useMemo, useState } from "react"
import { documentText, editedDocumentOf } from "./claudeSettings.ts"
import { ClaudeMessages } from "./messages.ts"
import { type Saved, useClaudeSave } from "./useClaudeSave.ts"

const sameText = (a: string, b: string) => a === b

/** The whole file but its hidden values, as JSON, saved with its bar. */
export const JsonSection = ({ saved }: { readonly saved: Saved }) => {
  const t = useT(ClaudeMessages)
  const save = useClaudeSave()
  const savedText = useMemo(() => documentText(saved.document), [saved.document])
  const {
    value: text,
    dirty,
    on,
    change,
    discard,
    settle,
  } = useDraft(savedText, saved.document, sameText)
  const [pending, setPending] = useState(false)
  const edited = useMemo(() => editedDocumentOf(text), [text])
  const problem =
    edited._tag === "NotObject"
      ? t("jsonNotObject")
      : edited._tag === "NotJson"
        ? edited.line === null
          ? t("jsonInvalid")
          : t("jsonInvalidAt", { line: edited.line })
        : undefined
  const submit = async () => {
    if (edited._tag !== "Document") return
    setPending(true)
    if (await save({ _tag: "Replace", document: edited.document }, on)) settle(text)
    setPending(false)
  }
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
    >
      <CodeField
        aria-label={t("jsonLabel")}
        language="json"
        filename="settings.json"
        value={text}
        onChange={change}
        minLines={24}
        problemLine={edited._tag === "NotJson" ? (edited.line ?? undefined) : undefined}
      />
      <FormActionBar
        width="full"
        dirty={dirty}
        pending={pending}
        onSave={() => void submit()}
        onDiscard={discard}
        disabledReason={problem}
      />
    </form>
  )
}
