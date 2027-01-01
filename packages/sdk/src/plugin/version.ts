import { Schema } from "effect"
import { Text } from "../i18n/index.ts"

/**
 * With a change of something others write too: the `version` it was read with, `null` for a new one.
 * What they wrote since then is not lost, the change is refused.
 */
export const WasVersion = Schema.NullOr(Schema.String)

/** The files of the project that cannot be read, and why. */
export const FileProblems = Schema.Array(Schema.Struct({ file: Schema.String, problem: Text }))
export type FileProblems = typeof FileProblems.Type
