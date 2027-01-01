import type { Text } from "../i18n/index.ts"
import { type TemplateInfo, type TemplateSpec, templateInfo } from "../plugin/index.ts"
import { WorkTemplatesMessages } from "./messages.ts"
import { WORK } from "./rpcs.ts"
import type { RunnableKindInfo } from "./runnable.ts"
import type { StoreInfo } from "./store.ts"

const words = WorkTemplatesMessages.text

const MOST = {
  kind: "number",
  label: words("most"),
  ...{ initial: 20, min: 1, max: 200 },
} as const

/** What draws them, whatever the store: `templates` of the page of the core has the same names. */
const made =
  (of: string, from: Text) =>
  (name: string, spec: TemplateSpec): TemplateInfo =>
    templateInfo(spec, { id: `${of}.${name}`, from, of, draws: { plugin: WORK, name } })

/** What any store shows with nothing declared: its items as a list or a table, and how many. */
export const templatesOfStore = (
  { id, name, icon }: Pick<StoreInfo, "id" | "name" | "icon">,
  from: Text,
): ReadonlyArray<TemplateInfo> => {
  const make = made(id, from)
  const view = { kind: "view", store: id, label: words("view"), optional: true } as const
  return [
    make("list", {
      ...{ name: words("list", { items: name }), description: words("listHint"), icon },
      when: `To show items of the store ${id}, those of a view, one per line.`,
      inputs: { view, most: MOST },
    }),
    make("table", {
      ...{ name: words("table", { items: name }), description: words("tableHint"), icon: "table" },
      when: `To compare items of the store ${id} by what their fields hold.`,
      inputs: { view, most: MOST },
      ...{ least: { w: 6, h: 3 }, size: { w: 12, h: 5 } },
    }),
    make("number", {
      ...{ name: words("number", { items: name }), description: words("numberHint"), icon: "hash" },
      when: `To say how many items of the store ${id} a view has.`,
      inputs: { view },
      ...{ least: { w: 2, h: 2 }, size: { w: 3, h: 2 } },
    }),
  ]
}

/** What anything that runs shows with nothing declared: where its last runs are at. */
export const templatesOfKind = (
  { id, name, icon }: RunnableKindInfo,
  from: Text,
): ReadonlyArray<TemplateInfo> => [
  made(id, from)("progress", {
    ...{ name: words("progress", { kind: name }), description: words("progressHint"), icon },
    when: `To follow what one ${id} does: its last runs, as they go.`,
    inputs: {
      runnable: { kind: "reference", of: id, label: name },
      most: { ...MOST, initial: 5, max: 50 },
    },
  }),
]
