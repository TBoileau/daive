import { navigate, useRun } from "@daive/sdk/web"
import {
  Button,
  ConfirmDialog,
  Dialog,
  Field,
  IconButton,
  type IconButtonProps,
  Input,
  Menu,
} from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { Archive, ArchiveRestore, EllipsisVertical, Pencil, Trash2 } from "lucide-react"
import { useState } from "react"
import type { Session } from "../../shared/sessions.ts"
import { SessionsMessages } from "../../shared/sessionsMessages.ts"
import { client } from "./client.ts"

/** What a session is called: what it is about, until something is said. */
export const useTitleOf = () => {
  const t = useT(SessionsMessages)
  return ({ title }: Pick<Session, "title">) => title || t("newSession")
}

/** What can be done of a session, besides talking in it. */
export const SessionMenu = ({
  session,
  size,
}: {
  readonly session: Session
  readonly size?: IconButtonProps["size"]
}) => {
  const t = useT(SessionsMessages)
  const title = useTitleOf()(session)
  const { id, open } = session
  const { run: setOpen } = useRun(client.mutation(open ? "CloseSession" : "OpenSession"))
  const { run: remove } = useRun(client.mutation("RemoveSession"))
  const [shown, setShown] = useState<"rename" | "remove" | null>(null)
  return (
    <>
      <Menu
        align="end"
        aria-label={t("menuOf", { title })}
        trigger={<IconButton icon={EllipsisVertical} size={size} label={t("menuOf", { title })} />}
        items={[
          { key: "rename", label: t("rename"), icon: Pencil, onSelect: () => setShown("rename") },
          {
            key: "open",
            label: t(open ? "close" : "reopen"),
            description: t(open ? "closeHint" : "reopenHint"),
            icon: open ? Archive : ArchiveRestore,
            onSelect: () => void setOpen({ payload: { id } }),
          },
          { type: "separator", key: "line" },
          {
            key: "remove",
            label: t("remove"),
            icon: Trash2,
            tone: "danger",
            onSelect: () => setShown("remove"),
          },
        ]}
      />
      {shown === "rename" ? <Rename session={session} onClose={() => setShown(null)} /> : null}
      <ConfirmDialog
        open={shown === "remove"}
        onOpenChange={(next) => setShown(next ? "remove" : null)}
        tone="danger"
        title={t("removeTitle", { title })}
        body={t("removeBody")}
        confirmLabel={t("remove")}
        onConfirm={async () => {
          const done = await remove({ payload: { id } })
          if (done !== null && location.pathname === `/sessions/${id}`) navigate("/sessions")
        }}
      />
    </>
  )
}

const Rename = ({
  session,
  onClose,
}: {
  readonly session: Session
  readonly onClose: () => void
}) => {
  const t = useT(SessionsMessages)
  const [title, setTitle] = useState(session.title)
  const { run, pending } = useRun(client.mutation("RenameSession"))
  const save = async () => {
    if (title.trim() === "") return
    if ((await run({ payload: { id: session.id, title } })) !== null) onClose()
  }
  return (
    <Dialog
      open
      size="sm"
      onOpenChange={onClose}
      title={t("renameTitle")}
      footer={
        <>
          <Button onClick={onClose}>{t("cancel")}</Button>
          <Button
            variant="primary"
            pending={pending}
            disabled={title.trim() === ""}
            onClick={() => void save()}
          >
            {t("save")}
          </Button>
        </>
      }
    >
      <form
        onSubmit={(event) => {
          event.preventDefault()
          void save()
        }}
      >
        <Field label={t("title")}>
          {({ id }) => (
            <Input id={id} value={title} onChange={(event) => setTitle(event.target.value)} />
          )}
        </Field>
      </form>
    </Dialog>
  )
}
