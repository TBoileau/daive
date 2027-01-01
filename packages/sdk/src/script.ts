/** What a script of a project is written with (`@daive/sdk/script`). */

export interface ScriptContext {
  /** What started it; `null` when I did. */
  readonly event: {
    /** `issues.created` */
    readonly type: string
    readonly title: string
    readonly data: unknown
  } | null
  /** What it was started with, as its inputs describe it. */
  readonly inputs: Readonly<Record<string, unknown>>
  /** The variables of the project, by name. */
  readonly variables: Readonly<Record<string, unknown>>
  /** What it was started on; `null` on nothing. */
  readonly item: {
    /** `issues.issues` */
    readonly store: string
    readonly id: string
    readonly title: string
    readonly values: Readonly<Record<string, unknown>>
  } | null
  /** Does something through a plugin. It waits for my yes when that changes something. */
  readonly act: (action: string, input?: object) => Promise<unknown>
  /** Writes a line in the run. */
  readonly log: (...words: ReadonlyArray<unknown>) => void
}

/** What it gives back is what its outputs describe. */
export type Script = (context: ScriptContext) => unknown

/**
 * `daive/scripts/<name>.ts` exports one by default. The comment at the top of the file says what it
 * is for, `@on` what it starts on, and `@actions` what it may do:
 *
 *     /**
 *      * Labels the issues that come without one.
 *      *
 *      * @on issues.created
 *      * @actions issues.read issues.comment
 *      *\/
 *     export default defineScript(async ({ event, act, log }) => { … })
 */
export const defineScript = (script: Script): Script => script
