import { navigate, useRun } from "@daive/sdk/web"
import { Button, Dialog, Field, PathField, Switch } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { useAtomSet } from "@effect/atom-react"
import { FolderPlus } from "lucide-react"
import { useCallback, useState } from "react"
import { workspaceHref } from "../../shared/work.ts"
import { WorkMessages } from "../../shared/workMessages.ts"
import { client } from "./client.ts"

const addAtom = client.mutation("AddWorkspace")
const foldersAtom = client.mutation("ListFolders")

/** Adds any folder of this computer, a repository or not. */
export const AddWorkspace = () => {
  const t = useT(WorkMessages)
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant="primary" icon={FolderPlus} onClick={() => setOpen(true)}>
        {t("addWorkspace")}
      </Button>
      {open ? <Adding onClose={() => setOpen(false)} /> : null}
    </>
  )
}

const Adding = ({ onClose }: { readonly onClose: () => void }) => {
  const t = useT(WorkMessages)
  const [path, setPath] = useState("~/")
  const [trusted, setTrusted] = useState(false)
  const { run, pending } = useRun(addAtom)
  const { run: trust } = useRun(client.mutation("TrustWorkspace"))
  // A path half typed has no folder: the field says it, a toast would be too much.
  const list = useAtomSet(foldersAtom, { mode: "promise" })
  const browse = useCallback(
    async (dir: string) => {
      const found = await list({ payload: { path: dir } })
      return found.folders.map(({ name, repository }) => ({
        name,
        path: `${found.path === "/" ? "" : found.path}/${name}`,
        kind: repository ? ("git" as const) : ("dir" as const),
      }))
    },
    [list],
  )
  const add = async () => {
    const done = await run({ payload: { path } })
    if (done !== null && trusted) await trust({ payload: { id: done.value, trusted } })
    if (done !== null) navigate(workspaceHref(done.value))
  }
  return (
    <Dialog
      open
      onOpenChange={onClose}
      title={t("addWorkspace")}
      description={t("addWorkspaceHint")}
      footer={
        <>
          <Button onClick={onClose}>{t("cancel")}</Button>
          <Button
            variant="primary"
            pending={pending}
            disabled={path.trim() === ""}
            onClick={() => void add()}
          >
            {t("add")}
          </Button>
        </>
      }
    >
      <Field label={t("folder")} help={t("folderHint")}>
        {({ id, describedBy }) => (
          <PathField
            id={id}
            aria-describedby={describedBy}
            value={path}
            onChange={setPath}
            browse={browse}
            defaultOpen
          />
        )}
      </Field>
      <Switch
        className="mt-4"
        checked={trusted}
        label={t("trust")}
        description={t("trustHint")}
        onChange={setTrusted}
      />
    </Dialog>
  )
}
