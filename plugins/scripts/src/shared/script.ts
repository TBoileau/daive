import { EMPTY_HEAD, RunnableFile, RunnableHead } from "@daive/sdk/work"
import { Schema } from "effect"

/** A script as it is written: `source` is its code. */
export const Script = Schema.Struct({ ...RunnableHead.fields, source: Schema.NonEmptyString })
export type Script = typeof Script.Type
export { RunnableFile as ScriptFile }

export const NEW_SCRIPT: Script = {
  ...EMPTY_HEAD,
  source: `import { defineScript } from "@daive/sdk/script"

export default defineScript(async ({ log }) => {
  log("Hello")
})
`,
}

/** The kind the scripts are, for what starts them. */
export const SCRIPT = "script"
export const SCRIPTS_HREF = "/scripts"
export const NEW_HREF = `${SCRIPTS_HREF}/+new`
export const scriptHref = (id: string) => `${SCRIPTS_HREF}/${encodeURIComponent(id)}`
