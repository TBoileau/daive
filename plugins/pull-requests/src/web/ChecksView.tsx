import { useLoadable } from "@daive/sdk/web"
import { AsyncContent, EmptyState, IconButton, List, LogView, Row, Skeleton } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { ExternalLink, ListChecks } from "lucide-react"
import { useState } from "react"
import { PullRequestsMessages } from "../shared/messages.ts"
import type { Check, PullRequest } from "../shared/pullRequest.ts"
import { rerunnable } from "../shared/rules.ts"
import { logAtom } from "./client.ts"
import { CheckBadge } from "./look.tsx"

const ORDER: ReadonlyArray<Check["state"]> = ["failed", "pending", "passed"]

/** What fails first, then what runs; and the end of the log of one that failed. */
export const ChecksView = ({
  pull,
  plain = false,
}: {
  readonly pull: PullRequest
  readonly plain?: boolean
}) => {
  const t = useT(PullRequestsMessages)
  const [picked, setPicked] = useState<string | null>(null)
  const checks = pull.checks.toSorted((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state))
  const told = rerunnable(pull)
  const shown = told.find(({ run }) => run === picked) ?? told[0]
  if (checks.length === 0) {
    return <EmptyState size="section" icon={ListChecks} description={t("noChecks")} />
  }
  return (
    <div className="flex flex-col gap-4">
      <List
        variant={plain ? "plain" : undefined}
        aria-label={t("checks")}
        items={checks}
        getKey={({ name, url, run }) => run ?? `${name} ${url}`}
        renderRow={(check) => {
          const { name, state, url, run } = check
          const badges = <CheckBadge state={state} />
          return run !== undefined && told.includes(check) ? (
            <Row
              title={name}
              badges={badges}
              onClick={() => setPicked(run)}
              controls={
                url === null ? undefined : (
                  <IconButton
                    size="sm"
                    icon={ExternalLink}
                    label={t("openCheck", { check: name })}
                    href={url}
                    target="_blank"
                  />
                )
              }
            />
          ) : (
            <Row
              title={name}
              badges={badges}
              {...(url === null ? {} : { href: url, chevron: "external" as const })}
            />
          )
        }}
      />
      {shown?.run === undefined ? null : (
        <Log key={shown.run} id={pull.id} run={shown.run} name={shown.name} />
      )}
    </div>
  )
}

const Log = ({
  id,
  run,
  name,
}: {
  readonly id: string
  readonly run: string
  readonly name: string
}) => {
  const t = useT(PullRequestsMessages)
  const { state, retry } = useLoadable(logAtom(id)(run))
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-small font-medium text-secondary">{t("logOf", { check: name })}</h3>
      <AsyncContent
        state={state}
        skeleton={<Skeleton className="h-24 w-full" />}
        errorTitle={t("logUnreadable")}
        onRetry={retry}
      >
        {(log) => (
          <LogView
            aria-label={t("logOf", { check: name })}
            text={log ?? ""}
            empty={t(log === null ? "logUnknown" : "noLog")}
          />
        )}
      </AsyncContent>
    </section>
  )
}
