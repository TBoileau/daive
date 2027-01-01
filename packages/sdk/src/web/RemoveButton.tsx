import { ConfirmDialog, IconButton } from "@daive/ui"
import { Trash2 } from "lucide-react"
import { type ReactNode, useState } from "react"

/** Removes what a page shows, once it is asked again. */
export const RemoveButton = ({
  label,
  title,
  body,
  confirmLabel,
  onRemove,
}: {
  readonly label: string
  readonly title: ReactNode
  readonly body: ReactNode
  readonly confirmLabel: string
  readonly onRemove: () => Promise<void>
}) => {
  const [asked, setAsked] = useState(false)
  return (
    <>
      <IconButton icon={Trash2} label={label} onClick={() => setAsked(true)} />
      <ConfirmDialog
        open={asked}
        onOpenChange={setAsked}
        tone="danger"
        title={title}
        body={body}
        confirmLabel={confirmLabel}
        onConfirm={onRemove}
      />
    </>
  )
}
