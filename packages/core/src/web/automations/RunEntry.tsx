import { useRun } from "@daive/sdk/web"
import { Banner, Button, CodeBlock, ToolCall } from "@daive/ui"
import { Markdown } from "@daive/ui/content"
import { useT, useText } from "@daive/ui/i18n/react"
import { useState } from "react"
import type { ActionEntry, Answer, Run, RunEntry } from "../../shared/automations.ts"
import { AutomationsMessages } from "../../shared/automationsMessages.ts"
import { client } from "./client.ts"

/** What is wrong with it, when something is. */
export const RunProblem = ({ run: { problem, status } }: { readonly run: Run }) => {
  const text = useText()
  return problem === null ? null : (
    <Banner tone={status === "failed" ? "danger" : "warning"}>{text(problem)}</Banner>
  )
}

/** What it said or did. */
export const Entry = ({ run, entry }: { readonly run: Run; readonly entry: RunEntry }) => {
  if (entry.kind === "action") return <Act run={run} entry={entry} />
  return run.kind === "agent" ? (
    <Markdown source={entry.text} variant="docs" />
  ) : (
    <pre className="font-mono text-mono whitespace-pre-wrap text-secondary">{entry.text}</pre>
  )
}

const STATUS = {
  waiting: "pending",
  running: "running",
  done: "done",
  refused: "denied",
  failed: "failed",
  cut: "failed",
} as const

/** Something it did or wants to do: whole in sight while it waits for my answer. */
export const Act = ({ run, entry }: { readonly run: Run; readonly entry: ActionEntry }) => {
  const t = useT(AutomationsMessages)
  const text = useText()
  const answer = useRun(client.mutation("AnswerRun"))
  const waits = entry.outcome === "waiting"
  const [said, setSaid] = useState<Answer>("yes")
  const button = (one: Answer, label: string, variant?: "primary") => (
    <Button
      variant={variant}
      pending={answer.pending && said === one}
      disabled={answer.pending && said !== one}
      onClick={() => {
        setSaid(one)
        void answer.run({ payload: { entry: entry.id, answer: one } })
      }}
    >
      {label}
    </Button>
  )
  const always = entry.always
  // A script has no one to judge what it does.
  const auto = run.kind === "agent" && run.auto !== true
  return (
    <ToolCall
      // Folded again once I answered.
      key={String(waits)}
      title={text(entry.about)}
      target={entry.action}
      status={STATUS[entry.outcome]}
      defaultOpen={waits}
      actions={
        waits ? (
          <>
            {button("yes", t("allow"), "primary")}
            {always === undefined ? null : button("always", t("alwaysAllow"))}
            {auto ? button("auto", t("autoMode")) : null}
            {button("no", t("refuse"))}
            <p className="basis-full text-small text-secondary">
              {always === undefined ? null : (
                <span className="block">{t("alwaysHint", { what: always.join(", ") })}</span>
              )}
              {auto ? <span className="block">{t("autoHint")}</span> : null}
            </p>
          </>
        ) : undefined
      }
    >
      {entry.problem === null ? null : <p className="text-danger">{text(entry.problem)}</p>}
      <CodeBlock code={entry.input} language="json" wrap />
    </ToolCall>
  )
}
