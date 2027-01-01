import type { ComponentType } from "react"
import type { InputsOf, TemplateInfo, TemplateInputs, TemplatePlace } from "../../plugin/index.ts"

/** What a template is drawn with: its inputs are right. It reads its data by itself. */
export interface TemplateProps<Inputs extends TemplateInputs = TemplateInputs> {
  readonly inputs: InputsOf<Inputs>
  readonly place: TemplatePlace
  readonly template: TemplateInfo
}

/** What draws a template, in a `TemplateBox`. */
export type TemplateComponent = ComponentType<
  // biome-ignore lint/suspicious/noExplicitAny: each has its own, which `defineWebPlugin` checks.
  Omit<TemplateProps, "inputs"> & { readonly inputs: any }
>
