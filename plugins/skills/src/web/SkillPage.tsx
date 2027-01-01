import type { PageProps } from "@daive/sdk/contracts/ui"
import { navigate, RemoveButton, useDraft, useLoadable, useRun } from "@daive/sdk/web"
import {
  AsyncContent,
  Banner,
  Chip,
  CodeBlock,
  CodeEditor,
  DataList,
  Disclosure,
  EditorBar,
  Field,
  FormActionBar,
  GroupLabel,
  ListSkeleton,
  Page,
  PageHeader,
  Section,
  Textarea,
} from "@daive/ui"
import { Markdown } from "@daive/ui/content"
import { useT } from "@daive/ui/i18n/react"
import { SkillsMessages } from "../shared/messages.ts"
import { isReadOnly, type ReadSkill, SKILL_FILE } from "../shared/skill.ts"
import { client, skillAtom } from "./client.ts"
import { PLACE_ICONS, usePlaceName } from "./look.ts"
import { SkillFiles } from "./SkillFiles.tsx"

/** A skill: what it is for, what it says, and its other files. */
export const SkillPage = ({ params }: PageProps) => {
  const t = useT(SkillsMessages)
  const { state, retry } = useLoadable(skillAtom(params.id ?? ""))
  return (
    <AsyncContent
      state={state}
      skeleton={<ListSkeleton />}
      errorTitle={t("unreadable")}
      onRetry={retry}
    >
      {(read) => <Shown key={read.skill.id} {...read} />}
    </AsyncContent>
  )
}

const Shown = ({
  skill,
  folder,
  linked,
  version,
  frontMatter,
  instructions,
  files,
  count,
  more,
}: ReadSkill) => {
  const t = useT(SkillsMessages)
  const { id, name, place, command, description } = skill
  const isFixed = isReadOnly(skill)
  const placeName = usePlaceName()(place)
  const draft = useDraft({ description: description ?? "", instructions }, version)
  const save = useRun(client.mutation("SaveSkill"))
  const remove = useRun(client.mutation("RemoveSkill"))
  const { value } = draft
  return (
    <Page
      header={
        <PageHeader
          size="detail"
          breadcrumb={[{ label: t("skills"), href: "/skills" }]}
          title={name}
          documentTitle={name}
          chips={<Chip icon={PLACE_ICONS[place.kind]}>{placeName}</Chip>}
          actions={
            isFixed ? null : (
              <RemoveButton
                label={t("remove")}
                title={t("removeTitle", { name })}
                body={t(linked ? "removeLinkBody" : "removeBody", { folder })}
                confirmLabel={t("remove")}
                onRemove={async () => {
                  const done = await remove.run({ payload: { id, folder, files: count } })
                  if (done !== null) navigate("/skills")
                }}
              />
            )
          }
        />
      }
      aside={
        <div className="flex flex-col gap-4">
          <GroupLabel>{t("details")}</GroupLabel>
          <DataList
            layout="stacked"
            items={[
              { key: t("call"), value: command, mono: true },
              { key: t("folder"), value: folder, mono: true },
            ]}
          />
          {frontMatter.trim() === "" ? null : (
            <Disclosure title={t("frontMatter")} persistKey="skills.frontMatter">
              <CodeBlock code={frontMatter.trimEnd()} language="yaml" wrap />
            </Disclosure>
          )}
        </div>
      }
    >
      {isFixed ? (
        <>
          <Banner tone="info">{t("readOnlyHint")}</Banner>
          <Section title={t("whatFor")}>
            <p className="text-body whitespace-pre-wrap text-secondary">
              {description ?? t("whatForUnread")}
            </p>
          </Section>
          <Section title={t("instructions")}>
            <Markdown source={instructions} variant="docs" />
          </Section>
        </>
      ) : (
        <div className="flex flex-col gap-6">
          {draft.dirty && draft.on !== version ? (
            <Banner tone="warning">{t("changedMeanwhile")}</Banner>
          ) : null}
          <Field
            label={t("whatFor")}
            help={description === null ? undefined : t("whatForHint")}
            warning={description === null ? t("whatForUnread") : undefined}
          >
            {({ id: field, describedBy }) => (
              <Textarea
                id={field}
                aria-describedby={describedBy}
                autosize={{ minRows: 2, maxRows: 12 }}
                disabled={description === null}
                value={value.description}
                onChange={({ target }) => draft.change({ ...value, description: target.value })}
              />
            )}
          </Field>
          <Field label={t("instructions")}>
            {({ id: field }) => (
              <CodeEditor
                id={field}
                header={<EditorBar file={SKILL_FILE} hint="Markdown" />}
                placeholders={[]}
                placeholderSyntax="dollar"
                minLines={16}
                value={value.instructions}
                onChange={(text) => draft.change({ ...value, instructions: text })}
              />
            )}
          </Field>
          <FormActionBar
            width="full"
            dirty={draft.dirty}
            pending={save.pending}
            onSave={async () => {
              const written = value
              const done = await save.run({
                payload: {
                  ...{ id, was: draft.on, instructions: written.instructions },
                  ...(description === null ? {} : { description: written.description }),
                },
              })
              if (done !== null) draft.settle(written)
            }}
            onDiscard={draft.discard}
          />
        </div>
      )}
      <SkillFiles skill={skill} files={files} more={more} />
    </Page>
  )
}
