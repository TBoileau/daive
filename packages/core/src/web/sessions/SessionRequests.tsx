import { useRun } from "@daive/sdk/web"
import { PermissionRequest, PlanRequest, QuestionRequest } from "@daive/ui"
import { Markdown } from "@daive/ui/content"
import { useT, useText } from "@daive/ui/i18n/react"
import { useState } from "react"
import type { Session, SessionAnswer, SessionRequest } from "../../shared/sessions.ts"
import { SessionsMessages } from "../../shared/sessionsMessages.ts"
import { TOOL_NAMES } from "../../shared/tools.ts"
import { useToolLook } from "../automations/toolLook.ts"
import { client } from "./client.ts"
import { ToolInput } from "./ToolDetail.tsx"

/** What a session waits for me to say, one thing at a time. */
export const SessionRequests = ({ session }: { readonly session: Session }) => {
  const [request] = session.requests
  return request === undefined ? null : (
    <Request key={request.id} session={session} request={request} />
  )
}

/** How far “always” goes. What it is about is named by the server, but for what is done here. */
const ALWAYS = {
  start: "alwaysStart",
  this: "alwaysThis",
  here: "alwaysHere",
  space: "alwaysSpace",
} as const

/** One thing it waits for, with its buttons. */
export const Request = ({
  session,
  request,
}: {
  readonly session: Session
  readonly request: SessionRequest
}) => {
  const t = useT(SessionsMessages)
  const text = useText()
  const lookOf = useToolLook()
  const { run } = useRun(client.mutation("AnswerSession"))
  // Its own: another session is answered from another tile.
  const [pending, setPending] = useState(false)
  const answer = async (said: SessionAnswer) => {
    setPending(true)
    await run({ payload: { id: session.id, request: request.id, answer: said } })
    setPending(false)
  }
  const shared = { id: request.id, pending }
  switch (request.kind) {
    case "permission": {
      const { about, tool, input, scope, always } = request
      const isTool = scope === "here" || TOOL_NAMES.some((name) => name === tool)
      return (
        <PermissionRequest
          {...shared}
          // What a plugin does is said with what it changes; a tool, by its name alone.
          title={isTool ? lookOf(tool).title : text(about)}
          onAllow={() => void answer({ type: "yes" })}
          always={
            always.length === 0
              ? undefined
              : {
                  label:
                    scope === "rules"
                      ? t("alwaysAllow", { what: always.join(", ") })
                      : t(ALWAYS[scope]),
                  onAllow: () => void answer({ type: "always" }),
                }
          }
          onDeny={(words) => void answer({ type: "no", words })}
        >
          <ToolInput tool={tool} input={input} />
        </PermissionRequest>
      )
    }
    case "question":
      return (
        <QuestionRequest
          {...shared}
          questions={request.questions.map(({ header, text: asked, many, options }) => ({
            ...{ key: asked, text: asked, header: header || undefined, many },
            options: options.map(({ label, description }) => ({
              ...{ value: label, label, description: description || undefined },
            })),
          }))}
          onAnswer={(answers) =>
            void answer({
              type: "answers",
              answers: Object.fromEntries(
                Object.entries(answers).map(([key, { picked, other }]) => [
                  key,
                  [...picked, other.trim()].filter(Boolean).join(", "),
                ]),
              ),
            })
          }
          onSkip={() => void answer({ type: "no", words: "" })}
        />
      )
    case "plan":
      return (
        <PlanRequest
          {...shared}
          approvals={[
            {
              key: "ask",
              label: t("approve"),
              onApprove: () => void answer({ type: "approved", mode: "default" }),
            },
            {
              key: "edits",
              label: t("approveEdits"),
              onApprove: () => void answer({ type: "approved", mode: "acceptEdits" }),
            },
          ]}
          onRevise={(words) => void answer({ type: "no", words })}
        >
          <Markdown source={request.plan} />
        </PlanRequest>
      )
  }
}
