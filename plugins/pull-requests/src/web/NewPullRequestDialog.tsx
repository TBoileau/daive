import { navigate, useLoadable, useRun } from "@daive/sdk/web"
import {
  AsyncContent,
  Button,
  Dialog,
  Field,
  Form,
  Input,
  ListSkeleton,
  Select,
  Switch,
  Textarea,
} from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { useState } from "react"
import { PullRequestsMessages } from "../shared/messages.ts"
import { pullHref } from "../shared/pullRequest.ts"
import { client, placesAtom } from "./client.ts"

const optionsOf = (names: ReadonlyArray<string>) =>
  names.map((name) => ({ value: name, label: name }))

export const NewPullRequestDialog = ({ onClose }: { readonly onClose: () => void }) => {
  const t = useT(PullRequestsMessages)
  const { state, value: places = [], retry } = useLoadable(placesAtom)
  const create = useRun(client.mutation("CreatePullRequest"))
  const [placeId, setPlace] = useState<string | null>(null)
  const [branch, setBranch] = useState<string | null>(null)
  const [pickedBase, setBase] = useState<string | null>(null)
  const [title, setTitle] = useState("")
  const [body, setBody] = useState("")
  const [draft, setDraft] = useState(false)
  const place = places.find(({ id }) => id === placeId) ?? places[0]
  const base = pickedBase ?? place?.base ?? null
  const ready = place !== undefined && branch !== null && base !== null && title.trim() !== ""
  const submit = async () => {
    if (!ready) return
    const created = await create.run({
      payload: { place: place.id, draft: { title, body, branch, base, draft } },
    })
    if (created === null) return
    onClose()
    navigate(pullHref(created.value.id))
  }
  return (
    <Dialog
      open
      onOpenChange={onClose}
      size="lg"
      title={t("newPull")}
      dirty={title !== "" || body !== ""}
      footer={
        <>
          <Button onClick={onClose}>{t("cancel")}</Button>
          <Button variant="primary" pending={create.pending} disabled={!ready} onClick={submit}>
            {t("create")}
          </Button>
        </>
      }
    >
      <AsyncContent
        state={state}
        skeleton={<ListSkeleton />}
        errorTitle={t("unreadable")}
        onRetry={retry}
      >
        {() => (
          <Form onSubmit={submit} width="full" aria-label={t("newPull")}>
            <Field label={t("createIn")}>
              {(ids) => (
                <Select
                  id={ids.id}
                  className="w-full"
                  value={place?.id ?? null}
                  onChange={(id) => {
                    setPlace(id)
                    setBranch(null)
                    setBase(null)
                  }}
                  options={places.map(({ id, name }) => ({ value: id, label: name }))}
                />
              )}
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t("branch")} required>
                {(ids) => (
                  <Select
                    id={ids.id}
                    className="w-full"
                    value={branch}
                    onChange={setBranch}
                    options={optionsOf(place?.branches.filter((name) => name !== base) ?? [])}
                  />
                )}
              </Field>
              <Field label={t("base")}>
                {(ids) => (
                  <Select
                    id={ids.id}
                    className="w-full"
                    value={base}
                    onChange={setBase}
                    options={optionsOf(place?.branches.filter((name) => name !== branch) ?? [])}
                  />
                )}
              </Field>
            </div>
            <Field label={t("title")} required>
              {(ids) => (
                <Input
                  id={ids.id}
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                />
              )}
            </Field>
            <Field label={t("body")}>
              {(ids) => (
                <Textarea
                  id={ids.id}
                  autosize={{ minRows: 5, maxRows: 14 }}
                  value={body}
                  onChange={(event) => setBody(event.target.value)}
                />
              )}
            </Field>
            <Switch checked={draft} onChange={setDraft} label={t("asDraft")} />
          </Form>
        )}
      </AsyncContent>
    </Dialog>
  )
}
