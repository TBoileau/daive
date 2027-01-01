import type { WizardStep } from "@daive/sdk/web"
import { CodeEditor, EditorBar, Field, Textarea } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { ScrollText } from "lucide-react"
import { SkillsMessages } from "../shared/messages.ts"
import { SKILL_FILE } from "../shared/skill.ts"

export const DescriptionField = ({
  value,
  isUnread = false,
  onChange,
}: {
  readonly value: string
  /** Its front matter is written in a way that is not changed here. */
  readonly isUnread?: boolean
  readonly onChange: (value: string) => void
}) => {
  const t = useT(SkillsMessages)
  return (
    <Field
      label={t("whatFor")}
      help={isUnread ? undefined : t("whatForHint")}
      warning={isUnread ? t("whatForUnread") : undefined}
    >
      {({ id, describedBy }) => (
        <Textarea
          id={id}
          aria-describedby={describedBy}
          autosize={{ minRows: 3, maxRows: 12 }}
          disabled={isUnread}
          value={value}
          placeholder={t("whatForExample")}
          onChange={({ target }) => onChange(target.value)}
        />
      )}
    </Field>
  )
}

/** The step where the skill says how it is done. */
export const useInstructionsStep = ({
  value,
  onChange,
}: {
  readonly value: string
  readonly onChange: (value: string) => void
}): WizardStep<"instructions"> => {
  const t = useT(SkillsMessages)
  return {
    id: "instructions",
    title: t("instructions"),
    summary: value.trim().slice(0, 300),
    sections: [
      {
        id: "instructions",
        icon: ScrollText,
        title: t("instructions"),
        description: t("instructionsHint"),
        status: value.trim() === "" ? "pending" : "done",
        children: (
          <CodeEditor
            aria-label={t("instructions")}
            header={<EditorBar file={SKILL_FILE} hint="Markdown" />}
            placeholder={t("firstInstructions")}
            placeholders={[]}
            placeholderSyntax="dollar"
            minLines={20}
            value={value}
            onChange={onChange}
          />
        ),
      },
    ],
  }
}
