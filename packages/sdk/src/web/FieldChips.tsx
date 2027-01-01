import { Tagline } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import type { SchemaFields } from "../schema/index.ts"
import { SdkMessages } from "./messages.ts"

/** What each field is, in a word: that of a named schema is its name. */
export const typesOf = (fields: SchemaFields) =>
  fields.map(({ name, type }) => ({
    name,
    type: type.kind === "ref" ? type.to : type.kind,
  }))

/** The fields of something in a line: `title text  done boolean`, and how many more. */
export const FieldChips = ({
  fields,
  most = 6,
}: {
  readonly fields: ReadonlyArray<{ readonly name: string; readonly type: string }>
  readonly most?: number
}) => {
  const t = useT(SdkMessages)
  return fields.length === 0 ? null : (
    <span className="flex min-w-0 items-center gap-1">
      {fields.slice(0, most).map(({ name, type }) => (
        <span key={name} className="truncate">
          <Tagline>
            {name} <span className="text-tertiary">{type}</span>
          </Tagline>
        </span>
      ))}
      {fields.length <= most ? null : (
        <span className="shrink-0 text-caption text-tertiary">
          {t("moreFields", { count: fields.length - most })}
        </span>
      )}
    </span>
  )
}
