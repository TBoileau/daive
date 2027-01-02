import { Check, CornerDownRight } from "lucide-react"
import { type ReactNode, useRef, useState } from "react"
import { cx, focusRing } from "../internal/cx.ts"
import { InsteadForm } from "../internal/InsteadForm.tsx"
import { useT } from "../internal/i18n.tsx"
import { present } from "../internal/present.ts"
import { useFocusKept } from "../internal/useFocusKept.ts"
import { WidgetCard } from "../layout/WidgetCard.tsx"
import { ComponentsMessages } from "../messages.ts"
import { toast } from "../overlay/toastStore.ts"
import { Button } from "../primitives/Button.tsx"

export interface Decision {
  readonly key: string
  /** What was decided: "Kept the old column for a release". */
  readonly title: string
  readonly reason: ReactNode
  /** On what, and where to read it. */
  readonly about?: { readonly label: string; readonly href: string } | undefined
  readonly time?: ReactNode
  /** What I said of it since. */
  readonly correction?: string | undefined
}

export interface DecisionsProps {
  readonly title: string
  /** Since when: "Since 14:20". */
  readonly since?: ReactNode
  readonly decisions: ReadonlyArray<Decision>
  /** True once it is sent: what was typed is kept otherwise. */
  readonly onCorrect: (key: string, words: string) => Promise<boolean>
  /** I have read those that are shown: they go. */
  readonly onSeen: (keys: ReadonlyArray<string>) => void
  readonly className?: string | undefined
}

/** What was decided without me, each with its reason and a way to correct it. */
export const Decisions = ({
  title,
  since,
  decisions,
  onCorrect,
  onSeen,
  className,
}: DecisionsProps) => {
  const t = useT(ComponentsMessages)
  return (
    <WidgetCard
      title={title}
      count={decisions.length}
      padding="none"
      className={cx("@container", className)}
      actions={
        <>
          {present(since) ? (
            <span className="hidden text-small text-tertiary @sm:inline">{since}</span>
          ) : null}
          <Button size="sm" icon={Check} onClick={() => onSeen(decisions.map(({ key }) => key))}>
            {t("decisionsSeen")}
          </Button>
        </>
      }
    >
      <ul className="divide-y divide-subtle">
        {decisions.map((decision) => (
          <Item key={decision.key} decision={decision} onCorrect={onCorrect} />
        ))}
      </ul>
    </WidgetCard>
  )
}

const Item = ({
  decision: { key, title, reason, about, time, correction },
  onCorrect,
}: {
  readonly decision: Decision
  readonly onCorrect: DecisionsProps["onCorrect"]
}) => {
  const t = useT(ComponentsMessages)
  const box = useRef<HTMLLIElement | null>(null)
  const keepFocus = useFocusKept(box)
  const [correcting, setCorrecting] = useState(false)
  const [pending, setPending] = useState(false)
  const close = () => {
    keepFocus("correct")
    setCorrecting(false)
  }
  const send = async (words: string) => {
    setPending(true)
    try {
      if (await onCorrect(key, words)) close()
    } catch {
      toast({ tone: "danger", title: t("failedGeneric") })
    } finally {
      setPending(false)
    }
  }
  return (
    <li ref={box} className="flex min-w-0 flex-col gap-1.5 break-words px-4 py-3">
      <div className="flex flex-wrap items-start gap-x-3 gap-y-1">
        <p className="min-w-48 flex-1 text-body font-medium text-primary">{title}</p>
        {present(time) ? <span className="text-small text-tertiary">{time}</span> : null}
        {correcting ? null : (
          <Button
            size="sm"
            variant="ghost"
            data-focus="correct"
            aria-label={t("correctNamed", { name: title })}
            onClick={() => setCorrecting(true)}
            className="-my-1"
          >
            {t("correct")}
          </Button>
        )}
      </div>
      <div className="text-small text-secondary">{reason}</div>
      {about === undefined ? null : (
        <a
          href={about.href}
          className={cx(
            "max-w-full self-start rounded-sm text-small text-accent hover:underline",
            focusRing,
          )}
        >
          {about.label}
        </a>
      )}
      {correction === undefined ? null : (
        <p className="flex items-start gap-1.5 text-small text-primary">
          <CornerDownRight aria-hidden className="mt-0.5 size-3.5 shrink-0 text-tertiary" />
          <span className="sr-only">{t("corrected")}</span>
          <span className="min-w-0">{correction}</span>
        </p>
      )}
      {correcting ? (
        <div className="flex pt-1">
          <InsteadForm
            about={title}
            submit={t("correct")}
            variant="primary"
            missing={t("correctMissing")}
            pending={pending}
            onSubmit={(words) => void send(words)}
            onCancel={close}
          />
        </div>
      ) : null}
    </li>
  )
}
