import type { Text } from "@daive/sdk/i18n"
import { runnablesAtom, schemasAtom, useLoadable } from "@daive/sdk/web"
import { TemplatesMessages } from "../shared/messages.ts"
import { misfits } from "../shared/misfits.ts"
import type { Page } from "../shared/page.ts"
import { templatesAtom } from "./client.ts"

/** The template and the script of a page, and why they do not go together. */
export const usePageParts = ({ template: id, script }: Pick<Page, "template" | "script">) => {
  const { value: read } = useLoadable(templatesAtom)
  const { value: work } = useLoadable(runnablesAtom)
  const { value: named } = useLoadable(schemasAtom)
  const template = read?.templates.find((one) => one.id === id)
  const runnable = work?.runnables.find((one) => one.id === script.id && one.kind === script.kind)
  const isRead = read !== undefined && work !== undefined && named !== undefined
  const problems: ReadonlyArray<Text> = !isRead
    ? []
    : template === undefined
      ? [TemplatesMessages.text("templateGone")]
      : runnable === undefined
        ? [TemplatesMessages.text("scriptGone")]
        : runnable.on.length > 0
          ? [TemplatesMessages.text("onlyOnItems")]
          : misfits(runnable.outputs, template.fields, named)
  return { isRead, template, runnable, named, problems }
}
