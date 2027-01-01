import { Component, type ErrorInfo, type ReactNode } from "react"
import { useT } from "../internal/i18n.tsx"
import { ComponentsMessages } from "../messages.ts"
import { ErrorState } from "./EmptyState.tsx"

export interface ErrorBoundaryProps {
  readonly children: ReactNode
  /** Another look than the red card, given what failed and how to start again. */
  readonly fallback?: ((error: unknown, retry: () => void) => ReactNode) | undefined
  readonly onError?: ((error: unknown, info: ErrorInfo) => void) | undefined
  /** When one of them changes, the failure is forgotten: the page's address, a record's id. */
  readonly resetKeys?: ReadonlyArray<unknown> | undefined
  readonly size?: "page" | "section" | undefined
}

const Failed = ({
  error,
  onRetry,
  size,
}: {
  readonly error: unknown
  readonly onRetry: () => void
  readonly size: "page" | "section"
}) => {
  const t = useT(ComponentsMessages)
  return (
    <ErrorState
      size={size}
      title={t("partFailed")}
      message={t("partFailedHelp")}
      detail={error instanceof Error ? error.message : String(error)}
      onRetry={onRetry}
    />
  )
}

/** Keeps what throws while rendering in its place: the rest of the page stays, and one can retry. */
export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  { readonly failed: { readonly error: unknown } | null }
> {
  override state: { readonly failed: { readonly error: unknown } | null } = { failed: null }

  static getDerivedStateFromError(error: unknown) {
    return { failed: { error } }
  }

  override componentDidCatch(error: unknown, info: ErrorInfo) {
    this.props.onError?.(error, info)
  }

  override componentDidUpdate(
    before: ErrorBoundaryProps,
    was: { readonly failed: { readonly error: unknown } | null },
  ) {
    const keys = this.props.resetKeys ?? []
    const old = before.resetKeys ?? []
    const changed = keys.length !== old.length || keys.some((key, i) => !Object.is(key, old[i]))
    // Failed with the new keys: nothing to forget.
    if (this.state.failed !== null && was.failed !== null && changed) this.retry()
  }

  readonly retry = () => this.setState({ failed: null })

  override render() {
    const { failed } = this.state
    if (failed === null) return this.props.children
    if (this.props.fallback !== undefined) return this.props.fallback(failed.error, this.retry)
    return <Failed error={failed.error} onRetry={this.retry} size={this.props.size ?? "section"} />
  }
}
