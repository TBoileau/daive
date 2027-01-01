import { Blocks, Maximize2, Pin } from "lucide-react"
import type { ReactNode } from "react"
import { cx } from "../internal/cx.ts"
import { useT } from "../internal/i18n.tsx"
import { present } from "../internal/present.ts"
import { AsyncContent, type Loadable } from "../layout/AsyncContent.tsx"
import { EmptyState } from "../layout/EmptyState.tsx"
import { ErrorBoundary } from "../layout/ErrorBoundary.tsx"
import { WidgetCard } from "../layout/WidgetCard.tsx"
import { ComponentsMessages } from "../messages.ts"
import { IconButton } from "../primitives/IconButton.tsx"
import { Skeleton } from "../primitives/Skeleton.tsx"
import type { LucideIcon, Tint } from "../types.ts"

export interface TemplateFrameProps<A> {
  readonly title: ReactNode
  readonly icon?: LucideIcon | undefined
  readonly tint?: Tint | undefined
  readonly count?: number | undefined
  /** What it shows, as it was read. */
  readonly state: Loadable<A>
  readonly children: (value: A) => ReactNode
  readonly isEmpty?: ((value: A) => boolean) | undefined
  /** One sentence for when there is nothing. */
  readonly empty?: ReactNode
  /** "The issues could not be read". */
  readonly errorTitle: ReactNode
  readonly onRetry?: (() => void) | undefined
  /** On the right of its title: buttons, a menu. */
  readonly actions?: ReactNode
  /** The page that shows the same, whole. */
  readonly href?: string | undefined
  /** It stays where it is while others come and go: the button that says so, or not. */
  readonly pin?:
    | { readonly pinned: boolean; readonly onChange: (pinned: boolean) => void }
    | undefined
  /** Under its content: its buttons, when they are the point of it. */
  readonly footer?: ReactNode
  /** `none` for a list that runs edge to edge. */
  readonly padding?: "none" | "sm" | "md" | undefined
  /** Starts again what failed while it was drawn. */
  readonly resetKeys?: ReadonlyArray<unknown> | undefined
  readonly className?: string | undefined
}

/**
 * A template in its place: a cell of a grid, an answer, a column. What is in it is laid out by the
 * width of the frame (`@container/template`), never by that of the window. What fails stays in it.
 */
export const TemplateFrame = <A,>({
  title,
  icon,
  tint,
  count,
  state,
  children,
  isEmpty,
  empty,
  errorTitle,
  onRetry,
  actions,
  href,
  pin,
  footer,
  padding = "md",
  resetKeys,
  className,
}: TemplateFrameProps<A>) => {
  const t = useT(ComponentsMessages)
  return (
    <WidgetCard
      title={title}
      icon={icon}
      tint={tint}
      count={count}
      footer={footer}
      padding={padding}
      busy={state._tag === "Loading"}
      className={cx(pin?.pinned === true && "border-accent/50! ring-1 ring-accent/20", className)}
      actions={
        present(actions) || href !== undefined || pin !== undefined ? (
          <>
            {actions}
            {pin === undefined ? null : (
              <IconButton
                icon={Pin}
                size="sm"
                label={t("templatePin")}
                pressed={pin.pinned}
                onClick={() => pin.onChange(!pin.pinned)}
              />
            )}
            {href === undefined ? null : (
              <IconButton icon={Maximize2} size="sm" label={t("templateOpen")} href={href} />
            )}
          </>
        ) : undefined
      }
    >
      <div className="@container/template min-h-full min-w-0">
        <ErrorBoundary resetKeys={resetKeys}>
          <AsyncContent
            state={state}
            skeleton={
              <div className={cx("flex flex-col gap-3", padding === "none" && "p-4")}>
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-4 w-3/5" />
              </div>
            }
            isEmpty={isEmpty}
            empty={
              <EmptyState
                size="inline"
                title={empty ?? t("templateEmpty")}
                className={cx(padding === "none" && "px-4")}
              />
            }
            errorTitle={errorTitle}
            onRetry={onRetry}
          >
            {children}
          </AsyncContent>
        </ErrorBoundary>
      </div>
    </WidgetCard>
  )
}

export interface TemplateGoneProps {
  /** As it was called, or its id when that is all there is. */
  readonly name: string
  /** Why it is not there: "The plugin Issues is off." */
  readonly reason: ReactNode
  readonly actions?: ReactNode
}

/** The place of a template that is not there any more: nothing moves until I say so. */
export const TemplateGone = ({ name, reason, actions }: TemplateGoneProps) => (
  <WidgetCard title={name}>
    <EmptyState size="inline" icon={Blocks} title={reason} primary={actions} />
  </WidgetCard>
)

export interface TemplateInAnswerProps {
  /** A `TemplateFrame`. */
  readonly children: ReactNode
  /** What it showed when it was written: "The checks were failing". */
  readonly then?: ReactNode
  /** When that was: a `RelativeTime`. */
  readonly time?: ReactNode
}

/**
 * A template in an answer, as wide as the conversation. It shows the state of today: the line
 * under it says what it showed then.
 */
export const TemplateInAnswer = ({ children, then, time }: TemplateInAnswerProps) => (
  <figure className="my-3 flex min-w-0 flex-col gap-1.5">
    <div className="flex max-h-[32rem] min-w-0 flex-col [&>*]:h-auto!">{children}</div>
    {present(then) ? (
      <figcaption className="flex flex-wrap items-baseline gap-x-2 text-small text-secondary">
        <span className="min-w-0">{then}</span>
        {present(time) ? <span className="text-tertiary">{time}</span> : null}
      </figcaption>
    ) : null}
  </figure>
)
