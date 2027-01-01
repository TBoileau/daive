import { useLoadable, useRun } from "@daive/sdk/web"
import {
  AsyncContent,
  ListSkeleton,
  PreferenceCard,
  PreferenceRow,
  Section,
  Select,
} from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { IssuesMessages } from "../shared/messages.ts"
import { client, targetsAtom } from "./client.ts"

/** Where new issues go in this project. */
export const IssuesSetup = () => {
  const t = useT(IssuesMessages)
  const { state, retry } = useLoadable(targetsAtom)
  const choose = useRun(client.mutation("ChooseTarget"))
  return (
    <AsyncContent
      state={state}
      skeleton={<ListSkeleton rows={1} />}
      errorTitle={t("unreadable")}
      onRetry={retry}
    >
      {({ targets, chosen, fixed }) => (
        <Section title={t("newIssues")}>
          <PreferenceCard>
            <PreferenceRow
              title={t("createIn")}
              description={fixed ? t("fixedByConfig") : t("newIssuesHint")}
              control={
                <Select
                  aria-label={t("createIn")}
                  className="w-52"
                  disabled={fixed}
                  value={chosen}
                  onChange={(target) => void choose.run({ payload: { target } })}
                  options={targets.map(({ id, name }) => ({ value: id, label: name }))}
                />
              }
            />
          </PreferenceCard>
        </Section>
      )}
    </AsyncContent>
  )
}
