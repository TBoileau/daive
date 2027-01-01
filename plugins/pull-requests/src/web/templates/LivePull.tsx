import { TemplateBox } from "@daive/sdk/web"
import { DataList } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { PullRequestsMessages } from "../../shared/messages.ts"
import type { PullRequest } from "../../shared/pullRequest.ts"
import { stageOf } from "../../shared/rules.ts"
import { Blocks } from "../Details.tsx"
import { StageBadge } from "../look.tsx"
import { PullButtons, RerunButton } from "../PullButtons.tsx"
import { type OfPull, usePullBox } from "./usePullBox.ts"

const conflictsOf = ({ conflicts }: PullRequest) =>
  conflicts === null ? "conflictsUnknown" : conflicts ? "conflictsSome" : "conflictsNone"

/** A pull request at a glance: who has the next move, and what keeps it from being merged. */
export const LivePull = (props: OfPull) => {
  const t = useT(PullRequestsMessages)
  const { pull, all, box } = usePullBox(props)
  return (
    <TemplateBox
      {...box}
      // Outside of what is read again: a review being written stays when a read fails.
      footer={
        pull === undefined ? undefined : (
          <div className="flex flex-wrap items-center gap-2">
            <PullButtons size="sm" pull={pull} all={all} />
          </div>
        )
      }
    >
      {() =>
        pull === undefined ? null : (
          <div className="flex flex-col gap-4">
            <div>
              <StageBadge stage={stageOf(pull, all)} />
            </div>
            <DataList
              items={[
                {
                  key: t("checks"),
                  value: (
                    <span className="flex flex-wrap items-center gap-2">
                      {pull.checks.length === 0
                        ? t("noChecks")
                        : t("passedOf", {
                            passed: pull.checks.filter(({ state }) => state === "passed").length,
                            all: pull.checks.length,
                          })}
                      <RerunButton pull={pull} />
                    </span>
                  ),
                },
                {
                  key: t("reviews"),
                  value: (
                    <>
                      {t(`review_${pull.review}`)}
                      {pull.openThreads === 0 ? null : (
                        <span className="block text-small text-secondary">
                          {t("openThreads", { count: pull.openThreads })}
                        </span>
                      )}
                    </>
                  ),
                },
                { key: t("conflicts"), value: t(conflictsOf(pull)) },
              ]}
            />
            <Blocks pull={pull} all={all} />
          </div>
        )
      }
    </TemplateBox>
  )
}
