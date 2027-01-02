import { Schema } from "effect"

/** What the page gives the frame of a view. */
export interface ToView {
  readonly props: { readonly data: unknown; readonly running: boolean; readonly done: number }
  readonly theme: { readonly dark: boolean; readonly tokens: Readonly<Record<string, string>> }
}

/** Whether I clicked in the view just before: said by the frame around it, never by its code. */
const clicked = { clicked: Schema.Boolean }

/** What the frame says, its height apart: its code may say anything at all. */
export const Asked = Schema.Union([
  Schema.Struct({
    ...clicked,
    type: Schema.Literal("run"),
    inputs: Schema.Record(Schema.String, Schema.Json),
  }),
  /** One of the actions of the plugins: the page asks me before it does it. */
  Schema.Struct({
    ...clicked,
    type: Schema.Literal("act"),
    action: Schema.String,
    input: Schema.Json,
  }),
  /** A page of the app: an address elsewhere would take away what the view shows. */
  Schema.Struct({
    ...clicked,
    type: Schema.Literal("open"),
    href: Schema.String.check(Schema.isPattern(/^\/(?![/\\])/)),
  }),
])
type Said<A> = A extends unknown ? Omit<A, "clicked"> : never
export type FromView =
  | Said<typeof Asked.Encoded>
  | { readonly type: "height"; readonly height: number }
