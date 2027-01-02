import { Card, GroupLabel } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import type { ReactNode } from "react"
import { TemplatesMessages } from "../shared/messages.ts"

/** What a template looks like now, beside its code. */
export const PreviewFrame = ({
  actions,
  children,
}: {
  readonly actions: ReactNode
  readonly children: ReactNode
}) => {
  const t = useT(TemplatesMessages)
  return (
    <section aria-label={t("preview")} className="flex h-full min-h-0 min-w-0 flex-col">
      <div className="flex h-10 shrink-0 items-center justify-between gap-3 border-b border-subtle px-3">
        <GroupLabel>{t("preview")}</GroupLabel>
        <div className="flex min-w-0 items-center gap-2">{actions}</div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto bg-canvas p-5">
        <Card>{children}</Card>
      </div>
    </section>
  )
}
