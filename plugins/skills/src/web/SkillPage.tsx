import type { PageProps } from "@daive/sdk/contracts/ui"
import { GuidedForm, navigate, RemoveButton, useDraft, useLoadable, useRun } from "@daive/sdk/web"
import {
  AsyncContent,
  Banner,
  Chip,
  CodeBlock,
  DataList,
  Disclosure,
  KindIcon,
  ListSkeleton,
  Page,
  PageHeader,
  PreviewCard,
  Section,
} from "@daive/ui"
import { Markdown } from "@daive/ui/content"
import { useT } from "@daive/ui/i18n/react"
import { Rocket, Sparkles, Tag } from "lucide-react"
import { SkillsMessages } from "../shared/messages.ts"
import { isReadOnly, type ReadSkill, SKILL_FILE } from "../shared/skill.ts"
import { client, skillAtom } from "./client.ts"
import { PLACE_ICONS, usePlaceName } from "./look.ts"
import { DescriptionField, useInstructionsStep } from "./SkillFields.tsx"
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
  const instructionsStep = useInstructionsStep({
    value: value.instructions,
    onChange: (text) => draft.change({ ...value, instructions: text }),
  })
  const others = <SkillFiles skill={skill} files={files} more={more} />
  const details = (
    <PreviewCard title={t("details")} icon={Rocket}>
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
    </PreviewCard>
  )
  return (
    <Page
      header={
        <PageHeader
          size="detail"
          breadcrumb={[{ label: t("skills"), href: "/skills" }]}
          leading={<KindIcon icon={Sparkles} tint="violet" size={36} label={t("skill")} />}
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
    >
      {isFixed ? (
        <div className="flex flex-col gap-6">
          <Banner tone="info">{t("readOnlyHint")}</Banner>
          <Section title={t("whatFor")}>
            <p className="text-body whitespace-pre-wrap text-secondary">
              {description ?? t("whatForUnread")}
            </p>
          </Section>
          <Section title={t("instructions")}>
            <Markdown source={instructions} variant="docs" />
          </Section>
          {others}
          {details}
        </div>
      ) : (
        <>
          {draft.dirty && draft.on !== version ? (
            <Banner tone="warning">{t("changedMeanwhile")}</Banner>
          ) : null}
          <GuidedForm
            isNew={false}
            closeHref="/skills"
            dirty={draft.dirty}
            pending={save.pending}
            disabledReason={undefined}
            onDiscard={draft.discard}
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
            aside={details}
            steps={[
              {
                id: "identity",
                title: t("stepIdentity"),
                summary: value.description,
                sections: [
                  {
                    id: "identity",
                    icon: Tag,
                    title: t("whatItIs"),
                    description: t("whatItIsHint"),
                    status: value.description.trim() === "" ? "empty" : "done",
                    children: (
                      <DescriptionField
                        value={value.description}
                        isUnread={description === null}
                        onChange={(next) => draft.change({ ...value, description: next })}
                      />
                    ),
                  },
                ],
              },
              instructionsStep,
              {
                id: "files",
                title: t("files"),
                summary:
                  files.length === 0 ? t("noFile") : t("countFiles", { count: files.length }),
                children: others,
              },
              {
                id: "review",
                title: t("stepReview"),
                description: t("stepReviewHint", { file: SKILL_FILE }),
              },
            ]}
          />
        </>
      )}
    </Page>
  )
}
