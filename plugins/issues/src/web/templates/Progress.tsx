import type { TemplateGiven } from "@daive/sdk/contracts/ui"
import { TemplateBox, useLoadable } from "@daive/sdk/web"
import { viewHref } from "@daive/sdk/work"
import { actionIconOf, ProgressBar } from "@daive/ui"
import { useFormatters, useT } from "@daive/ui/i18n/react"
import { IssuesMessages } from "../../shared/messages.ts"
import { issuesStore } from "../../shared/store.ts"
import { issuesAtom } from "../client.ts"
import { countedIn, type ProgressOf, progressOf } from "../filters.ts"

/** How far a project or a milestone is. */
export const Progress = ({ template, inputs }: TemplateGiven<ProgressOf>) => {
  const t = useT(IssuesMessages)
  const f = useFormatters()
  const { state, retry } = useLoadable(issuesAtom)
  const { project, milestone } = inputs
  return (
    <TemplateBox
      title={[project, milestone].filter((one) => one !== null).join(", ") || t("issues")}
      icon={actionIconOf(template.icon)}
      href={viewHref(issuesStore, "issues.all", countedIn(inputs))}
      state={state}
      isEmpty={({ issues }) => progressOf(issues, inputs).all === 0}
      empty={t("noneInView")}
      errorTitle={t("unreadable")}
      onRetry={retry}
    >
      {({ issues }) => {
        const { all, done, started, left } = progressOf(issues, inputs)
        const figures = [
          ["done", done],
          ["started", started],
          ["left", left],
        ] as const
        const said = t("doneOf", { done, all })
        return (
          <div className="flex flex-col gap-3">
            <p className="flex items-baseline justify-between gap-2">
              <span className="text-display-sm text-primary tabular-nums">
                {f.percent(done / all)}
              </span>
              <span className="text-small text-secondary">{said}</span>
            </p>
            <ProgressBar value={done} max={all} label={said} />
            <dl className="grid grid-cols-3 gap-2">
              {figures.map(([name, count]) => (
                <div key={name} className="flex flex-col">
                  <dt className="text-small text-tertiary">{t(name)}</dt>
                  <dd className="text-body text-primary tabular-nums">{f.number(count)}</dd>
                </div>
              ))}
            </dl>
            <p className="text-small text-tertiary">{t("countedHint")}</p>
          </div>
        )
      }}
    </TemplateBox>
  )
}
