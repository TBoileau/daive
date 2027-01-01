import type { Text } from "@daive/ui/i18n"
import type { ComponentType } from "react"

/** The parameters of a route: `:name` segments, and `*` for a last star. */
export interface PageProps {
  readonly params: Readonly<Record<string, string>>
}

/** `scroll` (default): the page scrolls; `fill`: its panes manage their own scroll. */
export type PageLayout = "scroll" | "fill"

/** A page, at `path` under the route of whoever declares it. */
export interface PageContract {
  /** `/`, `/items/:id`, or a final `*`. */
  readonly path: string
  readonly component: ComponentType<PageProps>
  /** The window's title while the page shows, unless the page's own header sets one. */
  readonly title: Text
  readonly layout?: PageLayout
  /**
   * Pages of one `frame`, with the same `component`, are one page: going from one to another keeps
   * it mounted, its state and the focus with it.
   */
  readonly frame?: string
}
