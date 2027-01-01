import type { TemplateGiven } from "@daive/sdk/contracts/ui"
import { useLoadable } from "@daive/sdk/web"
import { actionIconOf } from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { PullRequestsMessages } from "../../shared/messages.ts"
import { type PullRequest, pullHref, titleOf } from "../../shared/pullRequest.ts"
import { pullsAtom } from "../client.ts"

export type OfPull = TemplateGiven<{ readonly pull: string }>

const NONE: ReadonlyArray<PullRequest> = []

/** What the frame of a template about one pull request says, however that one is read. */
export const usePullFrame = <State>({
  template,
  id,
  pull,
  read: { state, retry },
}: {
  readonly template: OfPull["template"]
  readonly id: string
  readonly pull: PullRequest | undefined
  readonly read: { readonly state: State; readonly retry: () => void }
}) => {
  const t = useT(PullRequestsMessages)
  const text = useText()
  return {
    title: pull === undefined ? text(template.name) : titleOf(pull),
    icon: actionIconOf(template.icon),
    href: pullHref(id),
    state,
    errorTitle: t("unreadable"),
    onRetry: retry,
  }
}

/**
 * What a template about one pull request says in its frame. It is found in the list, which has all
 * but its comments and its files: nothing more is asked of its source.
 */
export const usePullBox = ({ template, inputs: { pull: id } }: OfPull) => {
  const t = useT(PullRequestsMessages)
  const read = useLoadable(pullsAtom)
  const { value } = read
  const all = value?.pulls ?? NONE
  const pull = all.find((one) => one.id === id)
  return {
    pull,
    all,
    box: {
      ...usePullFrame({ template, id, pull, read }),
      isEmpty: () => pull === undefined,
      empty: t("notRead"),
    },
  }
}
