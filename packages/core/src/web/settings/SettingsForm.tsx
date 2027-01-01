import type { Text } from "@daive/sdk/i18n"
import type { Setting } from "@daive/sdk/plugin"
import { useLoadable, useRun } from "@daive/sdk/web"
import {
  AsyncContent,
  DataList,
  type FieldDescriptor,
  Form,
  FormActionBar,
  GroupLabel,
  ListSkeleton,
  SchemaFields,
} from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { useState } from "react"
import type { PluginSettings } from "../../shared/core.ts"
import { CoreMessages } from "../../shared/messages.ts"
import { saveSettingsAtom, settingsAtom } from "./settings.ts"

/** How `setting` is drawn. */
const fieldOf = (
  name: string,
  setting: Setting,
  text: (words: Text) => string,
): FieldDescriptor => {
  const base = {
    name,
    label: text(setting.label),
    help: setting.help && text(setting.help),
    required: false,
  }
  switch (setting.kind) {
    case "choice":
      return {
        ...base,
        kind: "select",
        options: setting.options.map(({ value, label }) => ({ value, label: text(label) })),
      }
    case "number":
      return {
        ...base,
        kind: "number",
        min: setting.min,
        max: setting.max,
        unit: setting.unit && text(setting.unit),
      }
    default:
      return { ...base, kind: setting.kind }
  }
}

/** The settings of a plugin, in a form made from what it declares. */
export const SettingsForm = ({ plugin }: { readonly plugin: string }) => {
  const t = useT(CoreMessages)
  const { state, retry } = useLoadable(settingsAtom(plugin))
  return (
    <AsyncContent
      state={state}
      skeleton={<ListSkeleton rows={2} />}
      errorTitle={t("settingsUnreadable")}
      onRetry={retry}
    >
      {(read) => <SettingsFields plugin={plugin} read={read} />}
    </AsyncContent>
  )
}

const SettingsFields = ({
  plugin,
  read,
}: {
  readonly plugin: string
  readonly read: PluginSettings
}) => {
  const t = useT(CoreMessages)
  const text = useText()
  const [typed, setTyped] = useState<PluginSettings["values"]>({})
  const save = useRun(saveSettingsAtom)
  const names = Object.keys(read.settings)
  const free = names.filter((name) => !read.fixed.includes(name))
  const changed = Object.fromEntries(
    Object.entries(typed).filter(([name, value]) => value !== read.values[name]),
  )
  const submit = async () => {
    await save.run({ payload: { plugin, values: changed } })
  }
  return (
    <Form onSubmit={submit} aria-label={t("settings")}>
      <SchemaFields
        variant="card"
        fields={free.flatMap((name) => {
          const setting = read.settings[name]
          return setting === undefined ? [] : [fieldOf(name, setting, text)]
        })}
        values={{ ...read.values, ...typed }}
        onChange={(name, value) =>
          setTyped((all) => ({ ...all, [name]: value as PluginSettings["values"][string] }))
        }
      />
      {read.fixed.length === 0 ? null : <FixedSettings read={read} />}
      <FormActionBar
        dirty={Object.keys(changed).length > 0}
        pending={save.pending}
        onSave={submit}
        onDiscard={() => setTyped({})}
      />
    </Form>
  )
}

/** What the project decided for everyone: read, never changed here. */
const FixedSettings = ({ read }: { readonly read: PluginSettings }) => {
  const t = useT(CoreMessages)
  const text = useText()
  const shownAs = (setting: Setting, value: unknown) => {
    if (setting.kind === "toggle") return t(value === true ? "settingOn" : "settingOff")
    if (setting.kind !== "choice") return String(value)
    const option = setting.options.find((one) => one.value === value)
    return option === undefined ? String(value) : text(option.label)
  }
  return (
    <section className="flex flex-col gap-2">
      <GroupLabel>{t("fixedByConfig")}</GroupLabel>
      <DataList
        items={read.fixed.flatMap((name) => {
          const setting = read.settings[name]
          return setting === undefined
            ? []
            : [{ key: text(setting.label), value: shownAs(setting, read.values[name]) }]
        })}
      />
    </section>
  )
}
