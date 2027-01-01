import { NameField, useLoadable, useRun } from "@daive/sdk/web"
import {
  AsyncContent,
  Banner,
  Button,
  CodeBlock,
  CodeEditor,
  CodeField,
  ConfirmDialog,
  Dialog,
  EditorBar,
  IconButton,
  List,
  ListSkeleton,
  Row,
  Section,
} from "@daive/ui"
import { useFormatters, useT } from "@daive/ui/i18n/react"
import { FileText, Link, Plus, Trash2 } from "lucide-react"
import { useState } from "react"
import { SkillsMessages } from "../shared/messages.ts"
import { isFilePath, isReadOnly, type Skill, type SkillFile } from "../shared/skill.ts"
import { client, fileAtom } from "./client.ts"
import { languageOf } from "./languageOf.ts"

/** What a skill has beside its instructions. */
export const SkillFiles = ({
  skill,
  files,
  more,
}: {
  readonly skill: Skill
  readonly files: ReadonlyArray<SkillFile>
  readonly more: boolean
}) => {
  const t = useT(SkillsMessages)
  const format = useFormatters()
  const { id } = skill
  const isFixed = isReadOnly(skill)
  const [opened, setOpened] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [removed, setRemoved] = useState<SkillFile | null>(null)
  const { run } = useRun(client.mutation("RemoveSkillFile"))
  return (
    <Section
      title={t("files")}
      count={files.length}
      description={t("filesHint")}
      actions={
        isFixed ? null : (
          <Button icon={Plus} onClick={() => setCreating(true)}>
            {t("newFile")}
          </Button>
        )
      }
    >
      {files.length === 0 ? (
        <p className="text-body text-tertiary">{t("noFile")}</p>
      ) : (
        <List
          aria-label={t("files")}
          items={files}
          getKey={({ path }) => path}
          renderRow={(file) => {
            const { path, size, link } = file
            const Icon = link ? Link : FileText
            return (
              <Row
                {...(link ? {} : { onClick: () => setOpened(path) })}
                density="single"
                leading={<Icon aria-hidden className="size-4 text-tertiary" />}
                title={<span className="font-mono text-mono">{path}</span>}
                trailing={
                  <span className="text-small text-tertiary tabular-nums">
                    {link ? t("link") : format.bytes(size)}
                  </span>
                }
                controls={
                  isFixed ? undefined : (
                    <IconButton
                      icon={Trash2}
                      size="sm"
                      label={t("removeTitle", { name: path })}
                      onClick={() => setRemoved(file)}
                    />
                  )
                }
              />
            )
          }}
        />
      )}
      {more ? <p className="text-small text-tertiary">{t("moreFiles")}</p> : null}
      {opened === null ? null : (
        <FileDialog id={id} path={opened} isFixed={isFixed} onClose={() => setOpened(null)} />
      )}
      {creating ? (
        <FileEditor
          id={id}
          path={null}
          saved=""
          version={null}
          onClose={() => setCreating(false)}
        />
      ) : null}
      <ConfirmDialog
        open={removed !== null}
        onOpenChange={() => setRemoved(null)}
        tone="danger"
        title={t("removeTitle", { name: removed?.path ?? "" })}
        body={t("removeFileBody")}
        confirmLabel={t("remove")}
        onConfirm={async () => {
          if (removed === null) return
          const { path, size } = removed
          await run({ payload: { id, path, size } })
        }}
      />
    </Section>
  )
}

const FileDialog = ({
  id,
  path,
  isFixed,
  onClose,
}: {
  readonly id: string
  readonly path: string
  readonly isFixed: boolean
  readonly onClose: () => void
}) => {
  const t = useT(SkillsMessages)
  const { state, value, retry } = useLoadable(fileAtom(JSON.stringify([id, path])))
  // The one it was opened with: what is typed stays when the file is no text any more.
  const [opened, setOpened] = useState(value?.text ?? null)
  if (opened === null && value?.text != null) setOpened(value.text)
  if (opened !== null && !isFixed) {
    const { content, version } = opened
    return <FileEditor id={id} path={path} saved={content} version={version} onClose={onClose} />
  }
  return (
    <Dialog
      open
      size="xl"
      onOpenChange={onClose}
      title={path}
      footer={<Button onClick={onClose}>{t("close")}</Button>}
    >
      <AsyncContent
        state={state}
        skeleton={<ListSkeleton />}
        errorTitle={t("fileUnreadable")}
        onRetry={retry}
      >
        {({ text, unshown }) =>
          text === null ? (
            <Banner tone="info">{t(unshown ?? "binary")}</Banner>
          ) : (
            <CodeBlock code={text.content} language={/\.(\w+)$/.exec(path)?.[1]} wrap />
          )
        }
      </AsyncContent>
    </Dialog>
  )
}

/** Writes a file, over the version it was opened with: one changed since then is never lost. */
const FileEditor = ({
  id,
  path,
  saved,
  version,
  onClose,
}: {
  readonly id: string
  /** `null` for a new one. */
  readonly path: string | null
  readonly saved: string
  readonly version: string | null
  readonly onClose: () => void
}) => {
  const t = useT(SkillsMessages)
  const { run, pending } = useRun(client.mutation("SaveSkillFile"))
  const [opened] = useState({ saved, version })
  const [name, setName] = useState(path ?? "")
  const [content, setContent] = useState(saved)
  const isRight = isFilePath(name)
  const language = languageOf(name)
  const dirty = content !== opened.saved || (path === null && name !== "")
  const save = async () => {
    const done = await run({ payload: { id, path: name, content, was: opened.version } })
    if (done !== null) onClose()
  }
  return (
    <Dialog
      open
      size="xl"
      onOpenChange={onClose}
      dirty={dirty}
      title={path ?? t("newFile")}
      footer={
        <>
          <Button onClick={onClose}>{t("cancel")}</Button>
          <Button
            variant="primary"
            pending={pending}
            disabled={!dirty}
            disabledReason={isRight ? undefined : t("pathWrong")}
            onClick={() => void save()}
          >
            {t(path === null ? "create" : "save")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {path !== null ? null : (
          <NameField
            label={t("path")}
            help={t("pathHint")}
            pattern={{ test: isFilePath }}
            wrong={t("pathWrong")}
            value={name}
            onChange={setName}
          />
        )}
        {language === null ? (
          <CodeEditor
            aria-label={t("content")}
            header={<EditorBar file={name || t("newFile")} />}
            placeholders={[]}
            placeholderSyntax="dollar"
            value={content}
            onChange={setContent}
          />
        ) : (
          <CodeField
            aria-label={t("content")}
            language={language}
            value={content}
            onChange={setContent}
          />
        )}
      </div>
    </Dialog>
  )
}
