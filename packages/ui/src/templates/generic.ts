import { isOwnPath, safeHref } from "../content/markdownRules.ts"

/**
 * What a template shows when nothing better is known: plain data, that a script, an action or
 * Claude can give as it is.
 */
export type GenericContent =
  | { readonly type: "list"; readonly items: ReadonlyArray<GenericItem> }
  | {
      readonly type: "table"
      readonly columns: ReadonlyArray<string>
      readonly rows: ReadonlyArray<ReadonlyArray<string | number | null>>
    }
  | GenericFigure
  | {
      readonly type: "chart"
      readonly kind: "line" | "bar"
      /** Along the axis, in order. */
      readonly categories: ReadonlyArray<string>
      readonly series: ReadonlyArray<{
        readonly name: string
        readonly values: ReadonlyArray<number | null>
      }>
    }
  | { readonly type: "steps"; readonly steps: ReadonlyArray<GenericStep> }
  /** In Markdown. */
  | { readonly type: "text"; readonly text: string }
  | { readonly type: "links"; readonly links: ReadonlyArray<GenericLink> }
  | { readonly type: "image"; readonly src: string; readonly alt: string }
  | { readonly type: "deadline"; readonly at: number; readonly label?: string | undefined }
  | { readonly type: "comparison"; readonly choices: ReadonlyArray<GenericChoice> }

export interface GenericItem {
  readonly title: string
  readonly detail?: string | undefined
  /** In a word: "Failed". */
  readonly state?: string | undefined
  readonly tone?: GenericTone | undefined
  readonly href?: string | undefined
}
export type GenericTone = "neutral" | "working" | "success" | "warning" | "danger"

export interface GenericFigure {
  readonly type: "number"
  readonly value: number
  readonly unit?: string | undefined
  readonly label?: string | undefined
  /** Those before it and itself, oldest first: how it went. */
  readonly history?: ReadonlyArray<number> | undefined
  /** Which way is good news; neither when it is left out. */
  readonly better?: "up" | "down" | undefined
}

export interface GenericStep {
  readonly title: string
  readonly state: "waiting" | "working" | "done" | "failed"
  readonly detail?: string | undefined
}

export interface GenericLink {
  readonly title: string
  readonly href: string
  readonly detail?: string | undefined
}

export interface GenericChoice {
  readonly name: string
  readonly summary?: string | undefined
  readonly pros?: ReadonlyArray<string> | undefined
  readonly cons?: ReadonlyArray<string> | undefined
  readonly advised?: boolean | undefined
}

/** How a figure moved since the first of its history; `null` when there is nothing to compare. */
export const trendOf = ({ value, history = [], better }: GenericFigure) => {
  const [first] = history
  if (first === undefined || history.length < 2) return null
  const by = value - first
  const way = by === 0 ? "flat" : by > 0 ? "up" : "down"
  const tone =
    way === "flat" || better === undefined ? "neutral" : way === better ? "success" : "danger"
  return { by, way, tone } as const
}

/** Where a link leads, when it is safe to follow: the web, or a page of Daive. */
export const linkOf = (href: string) => safeHref(href, ownPage)
/** For what follows links by itself. */
export const ownPage = (href: string) => (isOwnPath(href) ? href : null)

/** An image is drawn from Daive or from its own bytes: another site would learn that I read it. */
export const isOwnImage = (src: string) =>
  isOwnPath(src) || /^data:image\/(?:png|jpeg|gif|webp);base64,/.test(src)
