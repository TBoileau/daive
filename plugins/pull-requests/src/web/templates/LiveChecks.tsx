import { TemplateBox } from "@daive/sdk/web"
import { useT } from "@daive/ui/i18n/react"
import { PullRequestsMessages } from "../../shared/messages.ts"
import { ChecksView } from "../ChecksView.tsx"
import { RerunButton } from "../PullButtons.tsx"
import { type OfPull, usePullBox } from "./usePullBox.ts"

/** The checks of a pull request while they run. */
export const LiveChecks = (props: OfPull) => {
  const t = useT(PullRequestsMessages)
  const { pull, box } = usePullBox(props)
  return (
    <TemplateBox
      {...box}
      title={pull === undefined ? box.title : t("checksOf", { key: pull.key })}
      actions={pull === undefined ? undefined : <RerunButton pull={pull} />}
    >
      {() => (pull === undefined ? null : <ChecksView pull={pull} plain />)}
    </TemplateBox>
  )
}
