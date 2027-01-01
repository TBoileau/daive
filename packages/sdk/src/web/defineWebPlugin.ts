import type { ComponentType } from "react"
import type { TemplateProps, UiContribution } from "../contracts/ui/index.ts"
import type { AnyPlugin, TemplateInputs, TemplateSpecs } from "../plugin/index.ts"

/** The web side of a plugin, as the shell mounts it. */
export interface WebPlugin {
  readonly plugin: AnyPlugin
  readonly contribution: UiContribution
}

/** What draws each template a plugin declares, given what it asks for. */
export type TemplatesDrawn<Specs extends TemplateSpecs> = {
  readonly [Name in keyof Specs]: ComponentType<
    TemplateProps<
      Specs[Name] extends { readonly inputs: infer Inputs extends TemplateInputs }
        ? Inputs
        : Record<never, never>
    >
  >
}
/** Nothing to draw for who declares none, and nothing to check of one that is not known. */
export type Drawn<P extends AnyPlugin> = [keyof P["templates"]] extends [never]
  ? unknown
  : string extends keyof P["templates"]
    ? unknown
    : { readonly templates: TemplatesDrawn<P["templates"]> }

/** The web side of a plugin. The addresses it declares are under its own: `/` is `/issues`. */
export const defineWebPlugin = <P extends AnyPlugin>(
  plugin: P,
  contribution: UiContribution & Drawn<P>,
): WebPlugin => ({ plugin, contribution })
