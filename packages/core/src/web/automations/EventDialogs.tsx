import { readValue } from "@daive/sdk/schema"
import {
  descriptorsOf,
  FieldsEditor,
  filledIn,
  NameField,
  schemasAtom,
  useLoadable,
  useRun,
} from "@daive/sdk/web"
import {
  Button,
  Dialog,
  Field,
  GroupLabel,
  Input,
  SchemaFields,
  schemaIsWhole,
  toast,
} from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { Result } from "effect"
import { useState } from "react"
import { type CustomEvent, EVENT_NAME } from "../../shared/automations.ts"
import { AutomationsMessages } from "../../shared/automationsMessages.ts"
import { client } from "./client.ts"

export type NamedEvent = CustomEvent & { readonly name: string; readonly version: string }

/** An event of my own: its name once and for all, and what it says. */
export const WriteEvent = ({
  event,
  onClose,
}: {
  /** `null` for a new one. */
  readonly event: NamedEvent | null
  readonly onClose: () => void
}) => {
  const t = useT(AutomationsMessages)
  const { run, pending } = useRun(client.mutation("SaveEvent"))
  const [name, setName] = useState(event?.name ?? "")
  const [title, setTitle] = useState(event?.title ?? "")
  const [help, setHelp] = useState(event?.help ?? "")
  const [fields, setFields] = useState(event?.data ?? [])
  const [unread, setUnread] = useState(false)
  const isRight = EVENT_NAME.test(name)
  const disabledReason = !isRight
    ? t("eventNameWrong")
    : title.trim() === ""
      ? t("needsTitle")
      : unread || !schemaIsWhole(fields)
        ? t("fieldsUnfinished")
        : undefined
  return (
    <Dialog
      open
      size="wide"
      onOpenChange={onClose}
      title={event === null ? t("newEvent") : event.title}
      description={t("myEventsHint")}
      footer={
        <>
          <Button onClick={onClose}>{t("cancel")}</Button>
          <Button
            variant="primary"
            pending={pending}
            disabledReason={disabledReason}
            onClick={async () => {
              const written = { title: title.trim(), help, data: fields }
              const done = await run({
                payload: { name, event: written, was: event?.version ?? null },
              })
              if (done !== null) onClose()
            }}
          >
            {t(event === null ? "create" : "save")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {event !== null ? null : (
          <NameField
            label={t("name")}
            help={t("eventNameHint")}
            pattern={EVENT_NAME}
            wrong={t("eventNameWrong")}
            value={name}
            onChange={setName}
          />
        )}
        <Field label={t("title")}>
          {({ id }) => (
            <Input id={id} value={title} onChange={({ target }) => setTitle(target.value)} />
          )}
        </Field>
        <Field label={t("whatFor")}>
          {({ id }) => (
            <Input id={id} value={help} onChange={({ target }) => setHelp(target.value)} />
          )}
        </Field>
        <GroupLabel>{t("whatItSays")}</GroupLabel>
        <FieldsEditor
          aria-label={t("whatItSays")}
          fields={fields}
          onChange={setFields}
          onUnread={setUnread}
        />
      </div>
    </Dialog>
  )
}

/** Says that an event of mine happens: the hooks that listen to it start. */
export const EmitEvent = ({
  event: { name, title, data },
  onClose,
}: {
  readonly event: NamedEvent
  readonly onClose: () => void
}) => {
  const t = useT(AutomationsMessages)
  const text = useText()
  const { value: schemas = {} } = useLoadable(schemasAtom)
  const { run, pending } = useRun(client.mutation("EmitEvent"))
  const [values, setValues] = useState<Readonly<Record<string, unknown>>>({})
  const drawn = descriptorsOf(data, schemas)
  const read = readValue(data, filledIn(data, values, drawn), schemas)
  return (
    <Dialog
      open
      onOpenChange={onClose}
      title={t("emitTitle", { name: title })}
      description={t("emitHint")}
      footer={
        <>
          <Button onClick={onClose}>{t("cancel")}</Button>
          <Button
            variant="primary"
            pending={pending}
            disabledReason={Result.isFailure(read) ? text(read.failure.reason) : undefined}
            onClick={async () => {
              if (Result.isFailure(read)) return
              if ((await run({ payload: { name, data: read.success } })) === null) return
              toast({ tone: "success", title: t("emitted", { name: title }) })
              onClose()
            }}
          >
            {t("emit")}
          </Button>
        </>
      }
    >
      {data.length === 0 ? (
        <p className="text-body text-secondary">{t("saysNothing")}</p>
      ) : (
        <SchemaFields
          fields={drawn}
          values={values}
          onChange={(field, value) => setValues((now) => ({ ...now, [field]: value }))}
        />
      )}
    </Dialog>
  )
}
