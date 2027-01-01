import { NameField } from "@daive/sdk/web"
import { Button, Dialog } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { type ReactNode, useState } from "react"
import { DATA_NAME } from "../../shared/data.ts"
import { DataMessages } from "../../shared/dataMessages.ts"

/** Names a new thing of the project; the rest is written on its page. */
export const NameDialog = ({
  title,
  help,
  pending,
  onCreate,
  onClose,
}: {
  readonly title: ReactNode
  readonly help: ReactNode
  readonly pending: boolean
  readonly onCreate: (name: string) => void
  readonly onClose: () => void
}) => {
  const t = useT(DataMessages)
  const [name, setName] = useState("")
  const isRight = DATA_NAME.test(name)
  return (
    <Dialog
      open
      size="sm"
      onOpenChange={onClose}
      title={title}
      footer={
        <>
          <Button onClick={onClose}>{t("cancel")}</Button>
          <Button
            variant="primary"
            pending={pending}
            disabled={!isRight}
            onClick={() => onCreate(name)}
          >
            {t("create")}
          </Button>
        </>
      }
    >
      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (isRight && !pending) onCreate(name)
        }}
      >
        <NameField
          label={t("name")}
          help={help}
          pattern={DATA_NAME}
          wrong={t("nameWrong")}
          value={name}
          onChange={setName}
        />
      </form>
    </Dialog>
  )
}
