import { TemplateBox } from "@daive/sdk/web"
import { useT } from "@daive/ui/i18n/react"
import { PullRequestsMessages } from "../../shared/messages.ts"
import { stackOf } from "../../shared/rules.ts"
import { StackList } from "../Details.tsx"
import { type OfPull, usePullBox } from "./usePullBox.ts"

/** The pull requests stacked on each other, the first to merge first. */
export const Stack = (props: OfPull) => {
  const t = useT(PullRequestsMessages)
  const { pull, all, box } = usePullBox(props)
  const stack = pull === undefined ? [] : stackOf(pull, all)
  return (
    <TemplateBox
      {...box}
      title={pull === undefined ? box.title : t("stackWith", { key: pull.key })}
      isEmpty={() => stack.length < 2}
      empty={pull === undefined ? box.empty : t("notStacked")}
      padding="none"
    >
      {() => <StackList stack={stack} current={props.inputs.pull} plain />}
    </TemplateBox>
  )
}
