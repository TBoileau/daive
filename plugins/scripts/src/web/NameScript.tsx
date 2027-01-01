import { Button, Dialog, Field, Form, Input } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { useState } from "react"
import { ScriptsMessages } from "../shared/messages.ts"

/** Asks for the one thing a script is not created without, once its code is written. */
export const NameScript = ({
  pending,
  onName,
  onClose,
}: {
  readonly pending: boolean
  readonly onName: (name: string) => void
  readonly onClose: () => void
}) => {
  const t = useT(ScriptsMessages)
  const [name, setName] = useState("")
  const isGiven = name.trim() !== ""
  const submit = () => {
    if (isGiven && !pending) onName(name.trim())
  }
  return (
    <Dialog
      open
      size="sm"
      onOpenChange={onClose}
      title={t("nameIt")}
      footer={
        <>
          <Button onClick={onClose}>{t("cancel")}</Button>
          <Button variant="primary" pending={pending} disabled={!isGiven} onClick={submit}>
            {t("create")}
          </Button>
        </>
      }
    >
      <Form aria-label={t("nameIt")} onSubmit={submit}>
        <Field label={t("name")} help={t("nameHint")}>
          {({ id, describedBy }) => (
            <Input
              id={id}
              aria-describedby={describedBy}
              autoFocus
              value={name}
              placeholder={t("nameExample")}
              onChange={({ target }) => setName(target.value)}
            />
          )}
        </Field>
      </Form>
    </Dialog>
  )
}
