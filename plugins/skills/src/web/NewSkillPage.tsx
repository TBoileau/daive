import { GuidedForm, NameField, navigate, useDraft, useLoadable, useRun } from "@daive/sdk/web"
import { KindIcon, Page, PageHeader, PreviewCard, RadioGroup, Step, Steps } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { FolderGit2, Rocket, Sparkles, Tag } from "lucide-react"
import { SkillsMessages } from "../shared/messages.ts"
import { SKILL_FILE, SKILL_NAME, skillHref } from "../shared/skill.ts"
import { client, skillsAtom } from "./client.ts"
import { usePlaceName } from "./look.ts"
import { DescriptionField, useInstructionsStep } from "./SkillFields.tsx"

const EMPTY = { place: "mine", name: "", description: "", instructions: "" }

/** Writes a skill step by step: its other files are added on its page. */
export const NewSkillPage = () => {
  const t = useT(SkillsMessages)
  const nameOf = usePlaceName()
  const { value: read } = useLoadable(skillsAtom)
  const { run, pending } = useRun(client.mutation("CreateSkill"))
  const { value, dirty, change: changeTo, discard } = useDraft(EMPTY, null)
  const change = (next: Partial<typeof EMPTY>) => changeTo({ ...value, ...next })
  const places = read?.places ?? []
  const place = places.find(({ id }) => id === value.place)
  const isNamed = SKILL_NAME.test(value.name)
  const disabledReason = !isNamed
    ? t("nameWrong")
    : value.instructions.trim() === ""
      ? t("needsInstructions")
      : undefined
  const instructions = useInstructionsStep({
    value: value.instructions,
    onChange: (text) => change({ instructions: text }),
  })
  return (
    <Page
      header={
        <PageHeader
          size="detail"
          breadcrumb={[{ label: t("skills"), href: "/skills" }]}
          leading={<KindIcon icon={Sparkles} tint="violet" size={36} label={t("skill")} />}
          title={value.name || t("newSkill")}
          documentTitle={t("newSkill")}
          description={t("noneHint")}
        />
      }
    >
      <GuidedForm
        isNew
        createLabel={t("create")}
        closeHref="/skills"
        dirty={dirty}
        pending={pending}
        disabledReason={disabledReason}
        onDiscard={discard}
        onSave={async () => {
          const done = await run({ payload: value })
          if (done !== null) navigate(skillHref(done.value))
        }}
        aside={
          <PreviewCard title={t("howItIsUsed")} icon={Rocket}>
            <Steps>
              <Step number={1} title={t("call")} muted={!isNamed}>
                <span className="font-mono text-mono-sm">/{value.name || t("name")}</span>
              </Step>
              <Step number={2} title={t("byItself")} muted={value.description.trim() === ""}>
                {value.description.trim() || t("noDescription")}
              </Step>
              <Step number={3} title={t("where")}>
                {place === undefined ? t("mine") : nameOf(place)}
              </Step>
            </Steps>
          </PreviewCard>
        }
        steps={[
          {
            id: "identity",
            title: t("stepIdentity"),
            description: t("stepIdentityHint"),
            summary: [value.name, value.description].filter(Boolean).join(" · "),
            sections: [
              {
                id: "identity",
                icon: Tag,
                title: t("whatItIs"),
                description: t("whatItIsHint"),
                status: isNamed ? "done" : "pending",
                children: (
                  <>
                    <NameField
                      label={t("name")}
                      help={t("nameHint")}
                      pattern={SKILL_NAME}
                      wrong={t("nameWrong")}
                      value={value.name}
                      onChange={(name) => change({ name })}
                    />
                    <DescriptionField
                      value={value.description}
                      onChange={(description) => change({ description })}
                    />
                  </>
                ),
              },
              {
                id: "where",
                icon: FolderGit2,
                title: t("where"),
                description: t("whereHint"),
                status: "done",
                children: (
                  <RadioGroup
                    variant="cards"
                    columns={2}
                    aria-label={t("where")}
                    value={value.place}
                    onChange={(place) => change({ place })}
                    options={places.map((one) => ({
                      value: one.id,
                      label: nameOf(one),
                      description: t(one.kind === "mine" ? "mineHint" : "workspaceHint"),
                    }))}
                  />
                ),
              },
            ],
          },
          instructions,
          {
            id: "review",
            title: t("stepReview"),
            description: t("stepReviewHint", { file: SKILL_FILE }),
          },
        ]}
      />
    </Page>
  )
}
