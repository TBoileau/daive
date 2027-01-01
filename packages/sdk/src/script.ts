/** What a script of a project is written with (`@daive/sdk/script`). */

/**
 * What one script takes, gives and may do. The editor of Daive fills it with what the head of the
 * file says; elsewhere it says nothing, and everything is `unknown`.
 */
// biome-ignore lint/suspicious/noEmptyInterface: declarations add to it
export interface ThisScript {}

type Said<Name extends string, Otherwise> =
  ThisScript extends Readonly<Record<Name, infer Type>> ? Type : Otherwise

/** What started it. */
export interface ScriptEvent {
  /** `issues.created` */
  readonly type: string
  readonly title: string
  readonly data: unknown
}

/** What it was started on. */
export interface ScriptItem {
  /** `issues.issues` */
  readonly store: string
  readonly id: string
  readonly title: string
  readonly values: Readonly<Record<string, unknown>>
}

export interface ScriptContext {
  /** What started it; `null` when I did. */
  readonly event: ScriptEvent | null
  /** What it was started with, as its inputs describe it. */
  readonly inputs: Said<"inputs", Readonly<Record<string, unknown>>>
  /** The variables of the project, by name. */
  readonly variables: Readonly<Record<string, unknown>>
  /** What it was started on; `null` on nothing. */
  readonly item: ScriptItem | null
  /** Does something through a plugin. It waits for my yes when that changes something. */
  readonly act: Said<"act", (action: string, input?: object) => Promise<unknown>>
  /** Writes a line in the run. */
  readonly log: (...words: ReadonlyArray<unknown>) => void
}

/** What it gives back is what its outputs describe. */
export type Script = (
  context: ScriptContext,
) => Said<"outputs", unknown> | Promise<Said<"outputs", unknown>>

/**
 * `daive/scripts/<name>.ts` exports one by default. The comment at its top says what it is, what it
 * takes and what it may do; the page of the script writes it:
 *
 *     /*---
 *     name: Label the issues
 *     on:
 *       - issues.issues
 *     actions:
 *       - issues.comment
 *     ---*\/
 *
 *     export default defineScript(async ({ item, act, log }) => { … })
 */
export const defineScript = (script: Script): Script => script
