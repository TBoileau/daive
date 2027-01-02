import {
  type Choice,
  ChoiceList,
  runnablesAtom,
  useDraft,
  useLoadable,
  useRun,
} from "@daive/sdk/web"
import { Field, FormActionBar, FormSection, NumberField, TagsInput, Textarea } from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { MessagesSquare, NotebookPen } from "lucide-react"
import { useMemo } from "react"
import { ACCEPT_PLANS, type Orders, START_SESSION } from "../../shared/spaces.ts"
import { SpacesMessages } from "../../shared/spacesMessages.ts"
import { type TOOL_GROUPS, TOOLS, ToolMessages } from "../../shared/tools.ts"
import { actionsAtom } from "../automations/client.ts"
import { useKindLook } from "../automations/look.tsx"
import { TOOL_ICONS } from "../automations/toolLook.ts"
import { useApp } from "../shell/app.ts"
import { client } from "./client.ts"

/** The tools a session asks me for: the others never do. */
const ASKED = ["files", "commands", "web", "delegation"] as const satisfies typeof TOOL_GROUPS

/** What the orchestrator of a space may do without me, and when it comes to me. */
export const OrdersForm = ({ id, orders }: { readonly id: string; readonly orders: Orders }) => {
  const t = useT(SpacesMessages)
  const text = useText()
  const lookOf = useKindLook()
  const { icons, names } = useApp()
  const { value: runnables } = useLoadable(runnablesAtom)
  const { value: actions } = useLoadable(actionsAtom)
  const save = useRun(client.mutation("SetOrders"))
  const draft = useDraft<Orders, string>(orders, JSON.stringify(orders))
  const { starts, accepts, critical, limit } = draft.value
  const change = (next: Partial<Orders>) => draft.change({ ...draft.value, ...next })

  const startable = runnables?.runnables.map(
    (one): Choice => ({
      ...{ value: `${one.kind}/${one.id}`, label: one.name, description: one.description },
      ...{ group: lookOf(one.kind).name, icon: lookOf(one.kind).icon },
    }),
  )
  const acceptable = useMemo(
    () =>
      actions && [
        ...actions
          // What starts something is ticked above.
          .filter(({ id, effect }) => effect === "write" && !id.startsWith("launch."))
          .map(({ id, title }): Choice => {
            const plugin = id.slice(0, id.indexOf("."))
            const name = names.get(plugin)
            return {
              ...{ value: id, label: text(title), description: id, icon: icons.get(plugin) },
              group: name === undefined ? plugin : text(name),
            }
          }),
        ...ASKED.flatMap((group) =>
          TOOLS[group].map(
            (tool): Choice => ({
              ...{ value: tool, label: text(ToolMessages.text(tool)), description: tool },
              ...{ group: text(ToolMessages.text(group)), icon: TOOL_ICONS[group] },
            }),
          ),
        ),
      ],
    [actions, icons, names, text],
  )
  // `Bash(git status:*)`: a part of a tool, which no list has.
  const isRule = (one: string) => one.includes("(")
  const rules = accepts.filter(isRule)
  const listed = accepts.filter((one) => !isRule(one))
  return (
    <div className="flex max-w-3xl flex-col gap-8">
      <FormSection id="critical" title={t("critical")} description={t("criticalHint")}>
        <Textarea
          aria-label={t("critical")}
          autosize={{ minRows: 2, maxRows: 8 }}
          placeholder={t("criticalExample")}
          value={critical}
          onChange={(event) => change({ critical: event.target.value })}
        />
      </FormSection>
      <FormSection id="starts" title={t("starts")} description={t("startsHint")}>
        <ChoiceList
          aria-label={t("starts")}
          empty=""
          choices={
            startable && [
              {
                ...{ value: START_SESSION, label: t("startSessions"), icon: MessagesSquare },
                ...{ description: t("startSessionsHint"), group: "Claude" },
              },
              ...startable,
            ]
          }
          value={starts}
          onChange={(starts) => change({ starts })}
        />
      </FormSection>
      <FormSection id="accepts" title={t("accepts")} description={t("acceptsHint")}>
        <ChoiceList
          aria-label={t("accepts")}
          empty=""
          choices={
            acceptable && [
              {
                ...{ value: ACCEPT_PLANS, label: t("acceptPlans"), icon: NotebookPen },
                ...{ description: t("acceptPlansHint"), group: "Claude" },
              },
              ...acceptable,
            ]
          }
          value={listed}
          onChange={(next) => change({ accepts: [...next, ...rules] })}
        />
        <Field label={t("rules")} help={t("rulesHint")}>
          {({ id }) => (
            <TagsInput
              id={id}
              value={rules}
              placeholder="Bash(git status:*)"
              accepts={(rule) => /^\w+\(.+\)$/.test(rule)}
              onChange={(next) => change({ accepts: [...listed, ...next] })}
            />
          )}
        </Field>
      </FormSection>
      <FormSection id="limit" title={t("limit")} description={t("limitHint")}>
        <NumberField
          aria-label={t("limit")}
          className="w-36"
          unit="%"
          min={1}
          max={100}
          placeholder={t("noLimit")}
          value={limit}
          onChange={(limit) => change({ limit })}
        />
      </FormSection>
      <FormActionBar
        width="full"
        dirty={draft.dirty}
        pending={save.pending}
        disabledReason={
          limit !== null && !(Number.isInteger(limit) && limit >= 1 && limit <= 100)
            ? t("limitWrong")
            : undefined
        }
        onDiscard={draft.discard}
        onSave={async () => {
          const written = draft.value
          if ((await save.run({ payload: { id, orders: written } })) !== null) draft.settle(written)
        }}
      />
    </div>
  )
}
