import {
  AsyncContent,
  EmptyState,
  ListSkeleton,
  TemplateFrame,
  type TemplateFrameProps,
} from "@daive/ui"
import { createContext, type ReactNode, use } from "react"

export type TemplateBoxProps<A> = TemplateFrameProps<A>

/** What a place adds to the template it holds. */
export const BoxContext = createContext<{
  /** It is the page itself, whose header says its name: no frame around it. */
  readonly bare: boolean
  /** Its menu, after the buttons of the template. */
  readonly actions: ReactNode
}>({ bare: false, actions: null })

/**
 * What every template draws itself in: its title, its state, its buttons. It has a frame in a grid
 * or in an answer, and none where it is the page.
 */
export const TemplateBox = <A,>(props: TemplateBoxProps<A>) => {
  const { bare, actions } = use(BoxContext)
  if (!bare) {
    return (
      <TemplateFrame
        {...props}
        actions={
          <>
            {props.actions}
            {actions}
          </>
        }
      />
    )
  }
  const { state, children, isEmpty, empty, errorTitle, onRetry, footer } = props
  return (
    <div className="flex min-w-0 flex-col gap-4">
      {props.actions || actions ? (
        <div className="flex flex-wrap items-center justify-end gap-2">
          {props.actions}
          {actions}
        </div>
      ) : null}
      <AsyncContent
        state={state}
        isEmpty={isEmpty}
        skeleton={<ListSkeleton />}
        empty={empty === undefined ? undefined : <EmptyState title={empty} />}
        errorTitle={errorTitle}
        onRetry={onRetry}
      >
        {children}
      </AsyncContent>
      {footer}
    </div>
  )
}
