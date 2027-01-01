import type { Text } from "@daive/sdk/i18n"
import { accepts, type Setting, type SettingValue } from "@daive/sdk/plugin"
import { useLoadable, useRun } from "@daive/sdk/web"
import {
  AsyncContent,
  GroupLabel,
  IconButton,
  Input,
  ListField,
  ListSkeleton,
  NumberField,
  PreferenceCard,
  PreferenceRow,
  RadioGroup,
  SavedMark,
  SecretField,
  SegmentedControl,
  Select,
  Switch,
} from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { Redacted } from "effect"
import { Lock, RotateCcw } from "lucide-react"
import { type ReactNode, useId, useRef, useState } from "react"
import type { PluginSettings } from "../../shared/core.ts"
import { CoreMessages } from "../../shared/messages.ts"
import { saveSecretAtom, saveSettingsAtom, settingsAtom } from "./settings.ts"
import { useTyped } from "./useTyped.ts"

/** How long a number stays as it is before it is saved: its arrows are clicked many times. */
const SETTLES_AFTER = 500
/** Above it, the choices do not fit side by side. */
const SIDE_BY_SIDE = 3

type Of<K extends Setting["kind"]> = Extract<Setting, { readonly kind: K }>
type Plain = Exclude<Setting, { readonly kind: "secret" }>

interface ControlProps<S extends Plain> {
  readonly setting: S
  readonly label: string
  readonly value: S["initial"]
  readonly disabled: boolean
  readonly save: (value: S["initial"]) => Promise<boolean>
}

/** A text, saved when I leave the field or press Enter. */
const TextControl = ({ setting, label, value, disabled, save }: ControlProps<Of<"text">>) => {
  const t = useT(CoreMessages)
  const typed = useTyped(value, save)
  const wrong = typed.typing && !accepts(setting, typed.shown.trim())
  const commit = () => {
    if (!typed.typing || wrong) return
    const next = typed.shown.trim()
    if (next === value) typed.discard()
    else void typed.save(next)
  }
  return (
    <div className="flex w-72 max-w-full flex-col gap-1">
      <Input
        aria-label={label}
        className="font-mono"
        spellCheck={false}
        autoComplete="off"
        placeholder={setting.placeholder}
        value={typed.shown}
        invalid={wrong}
        disabled={disabled}
        onChange={(event) => typed.type(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Escape") typed.discard()
          if (event.key !== "Enter") return
          // It may stand in a form of its own.
          event.preventDefault()
          commit()
        }}
      />
      {wrong ? <p className="text-small text-danger">{t("settingWrong")}</p> : null}
    </div>
  )
}

const NumberControl = ({ setting, label, value, disabled, save }: ControlProps<Of<"number">>) => {
  const text = useText()
  const typed = useTyped<number | null>(value, async (next) => next !== null && save(next))
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  return (
    <NumberField
      aria-label={label}
      className="w-36"
      value={typed.shown}
      min={setting.min}
      max={setting.max}
      unit={setting.unit && text(setting.unit)}
      disabled={disabled}
      onChange={(next) => {
        typed.type(next)
        clearTimeout(timer.current)
        if (!accepts(setting, next)) return
        timer.current = setTimeout(() => void typed.save(next as number), SETTLES_AFTER)
      }}
    />
  )
}

const ChoiceControl = ({ setting, label, value, disabled, save }: ControlProps<Of<"choice">>) => {
  const text = useText()
  const typed = useTyped(value, save)
  const shared = {
    "aria-label": label,
    value: typed.shown,
    onChange: (next: string) => void typed.save(next),
  }
  if (isDescribed(setting)) {
    return (
      <RadioGroup
        {...shared}
        className="w-full"
        variant="cards"
        columns={setting.options.length === 3 ? 3 : 2}
        disabled={disabled}
        options={setting.options.map((option) => ({
          value: option.value,
          label: text(option.label),
          description: option.help && text(option.help),
        }))}
      />
    )
  }
  const options = setting.options.map((option) => ({
    value: option.value,
    label: text(option.label),
    disabled,
  }))
  return options.length <= SIDE_BY_SIDE ? (
    <SegmentedControl {...shared} options={options} />
  ) : (
    <Select {...shared} className="w-52" disabled={disabled} options={options} />
  )
}

const ListControl = ({ setting, label, value, disabled, save }: ControlProps<Of<"list">>) => {
  const t = useT(CoreMessages)
  const typed = useTyped(value, save)
  return (
    <ListField
      mono
      aria-label={label}
      className="w-full"
      placeholder={setting.placeholder}
      value={typed.shown}
      disabled={disabled}
      validate={(item) => (accepts(setting, [item]) ? null : t("settingWrong"))}
      onChange={(next) => void typed.save([...next])}
    />
  )
}

const ToggleControl = ({ label, value, disabled, save }: ControlProps<Of<"toggle">>) => {
  const typed = useTyped(value, save)
  return (
    <Switch
      label={label}
      labelHidden
      checked={typed.shown}
      disabled={disabled}
      onChange={(next) => void typed.save(next)}
    />
  )
}

const Control = (props: ControlProps<Plain>) => {
  // `read.values` holds, for each setting, what its kind accepts.
  switch (props.setting.kind) {
    case "toggle":
      return <ToggleControl {...(props as unknown as ControlProps<Of<"toggle">>)} />
    case "number":
      return <NumberControl {...(props as unknown as ControlProps<Of<"number">>)} />
    case "text":
      return <TextControl {...(props as unknown as ControlProps<Of<"text">>)} />
    case "choice":
      return <ChoiceControl {...(props as unknown as ControlProps<Of<"choice">>)} />
    case "list":
      return <ListControl {...(props as unknown as ControlProps<Of<"list">>)} />
  }
}

/** Whether its options say more than their name: they are then drawn as cards. */
const isDescribed = (setting: Setting) =>
  setting.kind === "choice" && setting.options.some(({ help }) => help !== undefined)

const same = (a: SettingValue | undefined, b: SettingValue) =>
  JSON.stringify(a) === JSON.stringify(b)

interface RowProps {
  readonly plugin: string
  readonly name: string
  readonly read: PluginSettings
}

/** A setting: what it does, its control, saved as it changes, and the way back to what it was. */
const SettingRow = ({ plugin, name, read, setting }: RowProps & { readonly setting: Plain }) => {
  const t = useT(CoreMessages)
  const text = useText()
  const { run } = useRun(saveSettingsAtom)
  const [savedAt, setSavedAt] = useState<number | null>(null)
  const label = text(setting.label)
  const fixed = read.fixed.includes(name)
  const value = read.values[name] ?? setting.initial
  const save = async (next: SettingValue) => {
    const done = (await run({ payload: { plugin, values: { [name]: next } } })) !== null
    if (done) setSavedAt(Date.now())
    return done
  }
  const below = setting.kind === "list" || isDescribed(setting)
  const beside = (
    <>
      <SavedMark at={savedAt} label={t("settingsSaved")} />
      {fixed || same(value, setting.initial) ? null : (
        <IconButton
          icon={RotateCcw}
          size="sm"
          label={t("settingReset", { setting: label })}
          onClick={() => void save(setting.initial)}
        />
      )}
    </>
  )
  return (
    <PreferenceRow
      layout={below ? "below" : "side"}
      title={
        <span className="flex min-h-6 items-center gap-2">
          {label}
          {beside}
        </span>
      }
      description={setting.help && text(setting.help)}
      note={
        fixed ? (
          <span className="inline-flex items-center gap-1.5 text-tertiary">
            <Lock aria-hidden className="size-3.5" />
            {t("fixedByConfig")}
          </span>
        ) : undefined
      }
      control={
        <Control setting={setting} label={label} value={value} disabled={fixed} save={save} />
      }
    />
  )
}

/** A secret: written, never read again. */
const SecretRow = ({
  plugin,
  name,
  read,
  setting,
}: RowProps & { readonly setting: Of<"secret"> }) => {
  const t = useT(CoreMessages)
  const text = useText()
  const { run } = useRun(saveSecretAtom)
  const label = text(setting.label)
  const save = async (value: string | null) => {
    const secret = value === null ? null : Redacted.make(value)
    // The field keeps what was typed when this fails; a toast says why.
    if ((await run({ payload: { plugin, name, value: secret } })) === null) throw new Error()
  }
  return (
    <PreferenceRow
      layout="below"
      title={label}
      description={setting.help && text(setting.help)}
      control={
        <SecretField
          className="w-full"
          aria-label={label}
          status={{ set: read.secrets.includes(name), hint: null, updatedAt: null }}
          placeholder={t("secretPlaceholder")}
          clearTitle={t("secretClear", { setting: label })}
          clearBody={t("secretClearHint")}
          describeError={() => t("secretNotSaved")}
          onSave={save}
          onClear={() => save(null)}
        />
      }
    />
  )
}

/** Those of `read` that `shown` keeps, all without it, in cards, one for each group. */
export const SettingRows = ({
  plugin,
  read,
  shown = () => true,
}: {
  readonly plugin: string
  readonly read: PluginSettings
  readonly shown?: (setting: Setting, name: string) => boolean
}) => {
  const groups = new Map<string, Array<readonly [string, Setting]>>()
  for (const [name, setting] of Object.entries(read.settings)) {
    if (!shown(setting, name)) continue
    const key = JSON.stringify(setting.group ?? null)
    groups.set(key, [...(groups.get(key) ?? []), [name, setting]])
  }
  if (groups.size === 0) return null
  return (
    <div className="flex w-full flex-col gap-6">
      {[...groups].map(([key, settings]) => (
        <Group key={key} title={settings[0]?.[1].group}>
          {settings.map(([name, setting]) =>
            setting.kind === "secret" ? (
              <SecretRow key={name} {...{ plugin, name, read, setting }} />
            ) : (
              <SettingRow key={name} {...{ plugin, name, read, setting }} />
            ),
          )}
        </Group>
      ))}
    </div>
  )
}

const Group = ({
  title,
  children,
}: {
  readonly title: Text | undefined
  readonly children: ReactNode
}) => {
  const text = useText()
  const id = useId()
  if (title === undefined) return <PreferenceCard>{children}</PreferenceCard>
  return (
    <div className="flex flex-col gap-2">
      <GroupLabel id={id}>{text(title)}</GroupLabel>
      <PreferenceCard aria-labelledby={id}>{children}</PreferenceCard>
    </div>
  )
}

/** The settings of a plugin once they are read, as `children` shows them. */
export const WithSettings = ({
  plugin,
  children,
}: {
  readonly plugin: string
  readonly children: (read: PluginSettings) => ReactNode
}) => {
  const t = useT(CoreMessages)
  const { state, retry } = useLoadable(settingsAtom(plugin))
  return (
    <AsyncContent
      state={state}
      skeleton={<ListSkeleton rows={3} />}
      errorTitle={t("settingsUnreadable")}
      onRetry={retry}
    >
      {children}
    </AsyncContent>
  )
}
