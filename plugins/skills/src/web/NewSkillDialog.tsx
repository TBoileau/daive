import { NameField, navigate, useRun } from "@daive/sdk/web"
import { Button, Dialog, Field, Select, Textarea } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { useState } from "react"
import { SkillsMessages } from "../shared/messages.ts"
import { SKILL_NAME, type SkillPlace, skillHref } from "../shared/skill.ts"
import { client } from "./client.ts"
import { PLACE_ICONS, usePlaceName } from "./look.ts"

/** Names a skill and says what it is for; its instructions are written on its page. */
export const NewSkillDialog = ({
  places,
  onClose,
}: {
  readonly places: ReadonlyArray<SkillPlace>
  readonly onClose: () => void
}) => {
  const t = useT(SkillsMessages)
  const nameOf = usePlaceName()
  const { run, pending } = useRun(client.mutation("CreateSkill"))
  const [place, setPlace] = useState("mine")
  const [name, setName] = useState("")
  const [description, setDescription] = useState("")
  const create = async () => {
    const done = await run({
      payload: { place, name, description, instructions: t("firstInstructions") },
    })
    if (done !== null) navigate(skillHref(done.value))
  }
  return (
    <Dialog
      open
      onOpenChange={onClose}
      dirty={name + description !== ""}
      title={t("newSkill")}
      footer={
        <>
          <Button onClick={onClose}>{t("cancel")}</Button>
          <Button
            variant="primary"
            pending={pending}
            disabledReason={SKILL_NAME.test(name) ? undefined : t("nameWrong")}
            onClick={() => void create()}
          >
            {t("create")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <NameField
          label={t("name")}
          help={t("nameHint")}
          pattern={SKILL_NAME}
          wrong={t("nameWrong")}
          value={name}
          onChange={setName}
        />
        <Field label={t("whatFor")} help={t("whatForHint")}>
          {({ id, describedBy }) => (
            <Textarea
              id={id}
              aria-describedby={describedBy}
              autosize={{ minRows: 3, maxRows: 10 }}
              value={description}
              onChange={({ target }) => setDescription(target.value)}
            />
          )}
        </Field>
        <Field label={t("where")}>
          {({ id }) => (
            <Select
              id={id}
              value={place}
              onChange={setPlace}
              options={places.map((one) => ({
                value: one.id,
                label: nameOf(one),
                description: t(one.kind === "mine" ? "mineHint" : "workspaceHint"),
                icon: PLACE_ICONS[one.kind],
              }))}
            />
          )}
        </Field>
      </div>
    </Dialog>
  )
}
