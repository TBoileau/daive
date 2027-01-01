import { Check, CircleHelp, ListChecks, ShieldQuestion } from "lucide-react"
import { type ReactNode, useId, useState } from "react"
import { cx, focusRing } from "../internal/cx.ts"
import { useT } from "../internal/i18n.tsx"
import { present } from "../internal/present.ts"
import { ComponentsMessages } from "../messages.ts"
import { Button } from "../primitives/Button.tsx"
import { Input } from "../primitives/Input.tsx"
import { Textarea } from "../primitives/Textarea.tsx"
import type { LucideIcon } from "../types.ts"
import { type Answer, type Answers, answered, EMPTY_ANSWER, pick } from "./answers.ts"

interface FrameProps {
  readonly icon: LucideIcon
  readonly title: ReactNode
  readonly meta?: ReactNode
  readonly error?: ReactNode
  readonly actions: ReactNode
  readonly children?: ReactNode
  readonly className?: string | undefined
}

const Frame = ({ icon: Icon, title, meta, error, actions, children, className }: FrameProps) => {
  const id = useId()
  return (
    <article
      aria-labelledby={id}
      className={cx(
        "@container flex min-w-0 flex-col gap-3 rounded-2xl border border-waiting-line bg-raised p-4 shadow-sm",
        className,
      )}
    >
      <header className="flex min-w-0 items-center gap-2">
        <Icon aria-hidden className="size-4 shrink-0 text-waiting-dot" />
        <h3 id={id} className="min-w-0 flex-1 text-heading text-primary">
          {title}
        </h3>
        {present(meta) ? <span className="shrink-0 text-small text-tertiary">{meta}</span> : null}
      </header>
      {children}
      {present(error) ? (
        <p role="alert" className="text-small text-danger">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">{actions}</div>
    </article>
  )
}

/** What a session's request has whatever it asks. */
interface RequestProps {
  /** Which one it is: another one starts without what was typed for this one. */
  readonly id: string
  /** The answer is on its way. */
  readonly pending?: boolean | undefined
  /** Why the last answer did not go. */
  readonly error?: ReactNode
  readonly meta?: ReactNode
  readonly className?: string | undefined
}

export interface PermissionRequestProps extends RequestProps {
  /** What it wants to do: "Run a command". */
  readonly title: ReactNode
  /** Why it needs it. */
  readonly reason?: ReactNode
  /** On what: a command, a `Diff`. */
  readonly children?: ReactNode
  readonly onAllow: () => void
  /** Allow it from now on: what exactly is said by its `label`. */
  readonly always?: { readonly label: ReactNode; readonly onAllow: () => void } | undefined
  /** With what to do instead, or an empty text. */
  readonly onDeny: (instead: string) => void
}

/** A session asks before it acts: allow it, allow it from now on, or refuse and say what to do. */
export const PermissionRequest = (props: PermissionRequestProps) => (
  <Permission key={props.id} {...props} />
)

const Permission = ({
  title,
  reason,
  children,
  onAllow,
  always,
  onDeny,
  pending = false,
  ...frame
}: PermissionRequestProps) => {
  const t = useT(ComponentsMessages)
  const [denying, setDenying] = useState(false)
  const [instead, setInstead] = useState("")
  return (
    <Frame
      {...frame}
      icon={ShieldQuestion}
      title={title}
      actions={
        denying ? (
          <form
            className="flex min-w-0 flex-1 flex-wrap items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault()
              onDeny(instead.trim())
            }}
          >
            <Input
              // It takes the place of the button just pressed.
              autoFocus
              value={instead}
              onChange={(event) => setInstead(event.target.value)}
              placeholder={t("denyInstead")}
              aria-label={t("denyInstead")}
              className="min-w-48 flex-1"
            />
            <Button type="submit" variant="danger" pending={pending}>
              {t("deny")}
            </Button>
            <Button variant="ghost" onClick={() => setDenying(false)}>
              {t("cancel")}
            </Button>
          </form>
        ) : (
          <>
            <Button variant="success-solid" icon={Check} pending={pending} onClick={onAllow}>
              {t("allow")}
            </Button>
            {always === undefined ? null : (
              <Button variant="secondary" disabled={pending} onClick={always.onAllow}>
                {always.label}
              </Button>
            )}
            <Button variant="ghost" disabled={pending} onClick={() => setDenying(true)}>
              {t("deny")}
            </Button>
          </>
        )
      }
    >
      {present(reason) ? <p className="text-body text-secondary">{reason}</p> : null}
      {present(children) ? (
        <div className="max-h-80 min-w-0 overflow-auto rounded-xl">{children}</div>
      ) : null}
    </Frame>
  )
}

export interface RequestQuestion {
  readonly key: string
  /** Two words over it: "Database". */
  readonly header?: string | undefined
  readonly text: string
  /** Several answers may be picked. */
  readonly many?: boolean | undefined
  readonly options: ReadonlyArray<{
    readonly value: string
    readonly label: string
    readonly description?: string | undefined
  }>
}

export interface QuestionRequestProps extends RequestProps {
  readonly title?: ReactNode
  readonly questions: ReadonlyArray<RequestQuestion>
  /** By the key of each question. */
  readonly onAnswer: (answers: Answers) => void
  readonly onSkip?: (() => void) | undefined
}

/** A session asks one or more questions: pick among the answers it offers, or write another. */
export const QuestionRequest = (props: QuestionRequestProps) => (
  <Questions key={props.id} {...props} />
)

const Questions = ({
  title,
  questions,
  onAnswer,
  onSkip,
  pending = false,
  ...frame
}: QuestionRequestProps) => {
  const t = useT(ComponentsMessages)
  const [answers, setAnswers] = useState<Answers>({})
  const missing = questions.filter((question) => !answered(answers[question.key])).length
  const set = (key: string, answer: Answer) => setAnswers((all) => ({ ...all, [key]: answer }))
  return (
    <Frame
      {...frame}
      icon={CircleHelp}
      title={title ?? t("questionTitle", { count: questions.length })}
      actions={
        <>
          <Button
            variant="primary"
            pending={pending}
            disabledReason={missing > 0 ? t("answersMissing", { count: missing }) : undefined}
            onClick={() => onAnswer(answers)}
          >
            {t("answer")}
          </Button>
          {onSkip === undefined ? null : (
            <Button variant="ghost" disabled={pending} onClick={onSkip}>
              {t("skip")}
            </Button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-5">
        {questions.map((question) => (
          <Question
            key={question.key}
            question={question}
            answer={answers[question.key] ?? EMPTY_ANSWER}
            onChange={(answer) => set(question.key, answer)}
          />
        ))}
      </div>
    </Frame>
  )
}

const Question = ({
  question,
  answer,
  onChange,
}: {
  readonly question: RequestQuestion
  readonly answer: Answer
  readonly onChange: (answer: Answer) => void
}) => {
  const t = useT(ComponentsMessages)
  const id = useId()
  const many = question.many === true
  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className="mb-2 text-body text-primary">
        {question.header === undefined ? null : (
          <span className="block text-caption font-medium text-tertiary">{question.header}</span>
        )}
        <span id={id} className="font-medium">
          {question.text}
        </span>
        {many ? <span className="text-tertiary"> {t("severalAnswers")}</span> : null}
      </legend>
      <div className="grid gap-2 @[480px]:grid-cols-2">
        {question.options.map((option) => {
          const picked = answer.picked.includes(option.value)
          return (
            <label
              key={option.value}
              className={cx(
                "flex cursor-pointer items-start gap-2.5 rounded-xl border px-3 py-2.5 transition-colors duration-fast",
                "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus",
                picked
                  ? "border-accent bg-selected"
                  : "border-default hover:border-strong hover:bg-hover/50",
              )}
            >
              <input
                type={many ? "checkbox" : "radio"}
                name={id}
                checked={picked}
                onChange={() => onChange(pick(answer, option.value, many))}
                className="mt-0.5 size-4 shrink-0 accent-accent outline-hidden"
              />
              <span className="flex min-w-0 flex-col">
                <span className="text-body font-medium text-primary">{option.label}</span>
                {option.description === undefined ? null : (
                  <span className="text-small text-secondary">{option.description}</span>
                )}
              </span>
            </label>
          )
        })}
      </div>
      <Input
        value={answer.other}
        onChange={(event) =>
          onChange({
            picked: many || event.target.value === "" ? answer.picked : [],
            other: event.target.value,
          })
        }
        placeholder={t("otherAnswer")}
        aria-label={`${question.text} ${t("otherAnswer")}`}
      />
    </fieldset>
  )
}

export interface PlanRequestProps extends RequestProps {
  readonly title?: ReactNode
  /** The plan, usually a `Markdown`. */
  readonly children: ReactNode
  /** The ways to approve it, the first one being the main one. */
  readonly approvals: ReadonlyArray<{
    readonly key: string
    readonly label: ReactNode
    readonly onApprove: () => void
  }>
  /** Keep planning, with what to change. */
  readonly onRevise: (feedback: string) => void
}

/** A session shows its plan before it starts: approve it, or say what to change. */
export const PlanRequest = (props: PlanRequestProps) => <Plan key={props.id} {...props} />

const Plan = ({
  title,
  children,
  approvals,
  onRevise,
  pending = false,
  ...frame
}: PlanRequestProps) => {
  const t = useT(ComponentsMessages)
  const [feedback, setFeedback] = useState("")
  return (
    <Frame
      {...frame}
      icon={ListChecks}
      title={title ?? t("planTitle")}
      actions={
        <>
          {approvals.map((approval, index) => (
            <Button
              key={approval.key}
              variant={index === 0 ? "success-solid" : "secondary"}
              icon={index === 0 ? Check : undefined}
              pending={index === 0 && pending}
              disabled={index > 0 && pending}
              onClick={approval.onApprove}
            >
              {approval.label}
            </Button>
          ))}
          <Button
            variant="ghost"
            disabled={pending}
            disabledReason={feedback.trim() === "" ? t("planFeedbackMissing") : undefined}
            onClick={() => onRevise(feedback.trim())}
          >
            {t("keepPlanning")}
          </Button>
        </>
      }
    >
      <section
        aria-label={t("planTitle")}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrolled region the keys must reach.
        tabIndex={0}
        className={cx(
          "max-h-[50vh] overflow-y-auto rounded-xl border border-subtle bg-surface px-4 py-3",
          focusRing,
        )}
      >
        {children}
      </section>
      <Textarea
        value={feedback}
        onChange={(event) => setFeedback(event.target.value)}
        autosize={{ minRows: 1, maxRows: 6 }}
        placeholder={t("planFeedback")}
        aria-label={t("planFeedback")}
      />
    </Frame>
  )
}
