import type { Effect } from "effect"
import type { TemplateInfo } from "../plugin/index.ts"
import { Contracts, defineContract } from "./Contracts.ts"

/** Templates that are not known in advance: those a person writes. */
export interface ServedTemplates {
  /** The plugin they are of. */
  readonly id: string
  readonly all: Effect.Effect<ReadonlyArray<TemplateInfo>>
}

export const templateContract = defineContract<ServedTemplates>()("work.template")

/**
 * Adds templates to the catalog for as long as the plugin runs. Those it always has are declared
 * with it, in `definePlugin`.
 */
export const serveTemplates = (templates: ServedTemplates) =>
  Contracts.use((contracts) => contracts.provide(templateContract, templates))
