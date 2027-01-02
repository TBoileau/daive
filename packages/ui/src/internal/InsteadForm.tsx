import { useState } from "react"
import { ComponentsMessages } from "../messages.ts"
import { Button, type ButtonProps } from "../primitives/Button.tsx"
import { Input } from "../primitives/Input.tsx"
import { useT } from "./i18n.tsx"

/** In place of a button just pressed: what to do instead, in a few words. */
export const InsteadForm = ({
  about,
  submit,
  variant,
  missing,
  pending,
  onSubmit,
  onCancel,
}: {
  /** What it corrects, in the name of the field, where there are several. */
  readonly about?: string
  readonly submit: string
  readonly variant: ButtonProps["variant"]
  /** Why it cannot go without a word; without it, it can. */
  readonly missing?: string
  readonly pending: boolean
  readonly onSubmit: (words: string) => void
  readonly onCancel: () => void
}) => {
  const t = useT(ComponentsMessages)
  const [words, setWords] = useState("")
  const said = words.trim()
  const reason = said === "" ? missing : undefined
  return (
    <form
      className="flex min-w-0 flex-1 flex-wrap items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault()
        if (reason === undefined && !pending) onSubmit(said)
      }}
    >
      <Input
        // It takes the place of the button just pressed.
        autoFocus
        value={words}
        readOnly={pending}
        onChange={(event) => setWords(event.target.value)}
        placeholder={t("denyInstead")}
        aria-label={about === undefined ? t("denyInstead") : `${t("denyInstead")}: ${about}`}
        className="min-w-48 flex-1"
      />
      <Button type="submit" variant={variant} pending={pending} disabledReason={reason}>
        {submit}
      </Button>
      <Button variant="ghost" disabled={pending} onClick={onCancel}>
        {t("cancel")}
      </Button>
    </form>
  )
}
