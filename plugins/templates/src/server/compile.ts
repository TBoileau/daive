import { fileURLToPath } from "node:url"
import { literal, type Text } from "@daive/sdk/i18n"
import { Failure } from "@daive/sdk/plugin"
import { Effect } from "effect"
import { build, type InlineConfig, type Plugin, parseSync, Visitor } from "vite"
import { TemplatesMessages } from "../shared/messages.ts"
import { documentOf } from "./document.ts"

const RUNTIME = fileURLToPath(new URL("../web/frame/runtime.tsx", import.meta.url))
const ENTRY = "view.tsx"

/** What the runtime hands over to a view: see `runtime.tsx`. */
const GIVEN = ["react", "react/jsx-runtime"]

const bundle = (input: string, config: InlineConfig, output: object) =>
  Effect.tryPromise({
    try: async () => {
      const made = await build({
        ...config,
        // Neither the project it is started from nor the variables of this computer are its own.
        ...{ configFile: false, envFile: false, publicDir: false, logLevel: "silent" },
        mode: "production",
        build: {
          write: false,
          rolldownOptions: { input, output, preserveEntrySignatures: "strict" },
        },
      })
      const [first] = Array.isArray(made) ? made : [made]
      if (first === undefined || !("output" in first)) throw new Error("Nothing was made.")
      return first.output[0].code
    },
    catch: (error) => error,
  })

/** What a builder replaces by files of this computer: `new URL("/etc/hosts", import.meta.url)`. */
const refuseMeta = (source: string) =>
  new Visitor({
    MetaProperty: ({ meta }) => {
      if (meta.name !== "import") return
      throw new Failure({ reason: TemplatesMessages.text("noImportMeta") })
    },
  }).visit(parseSync(ENTRY, source).program)

/** The source of a view alone: whatever it imports is refused, so no file of this computer is read. */
const alone = (source: string): Plugin => ({
  name: "daive:view",
  enforce: "pre",
  resolveId: (id) => {
    if (id === ENTRY) return `\0${ENTRY}`
    if (GIVEN.includes(id)) return { id, external: true }
    throw new Failure({ reason: TemplatesMessages.text("importsOnlyReact", { module: id }) })
  },
  load: (id) => {
    if (id !== `\0${ENTRY}`) throw new Error(`${id} is not of this view.`)
    refuseMeta(source)
    return { code: source, moduleType: "tsx" }
  },
})

/** Why a view could not be made, and where: the builder draws it, for a terminal. */
const reasonOf = (error: unknown): Text => {
  const [first = error] =
    typeof error === "object" && error !== null && "errors" in error && Array.isArray(error.errors)
      ? (error.errors as ReadonlyArray<unknown>)
      : []
  for (const one of [first, (first as Error | undefined)?.cause]) {
    if (one instanceof Failure) return one.reason
  }
  const { message = String(first), loc } = first as {
    readonly message?: string
    readonly loc?: { readonly line: number; readonly column: number }
  }
  const [line = ""] = message.split("\n")
  const words = line.replace(/^\[[\w ]+\]\s*/, "")
  return literal(loc === undefined ? words : `${words} (${loc.line}:${loc.column + 1})`)
}

/** Makes the document of a view from its source. */
export const makeCompile = Effect.fn("makeCompile")(function* () {
  // React and what draws with it: the same for all of them.
  const runtime = yield* Effect.cached(
    bundle(RUNTIME, {}, { format: "iife", name: "daiveView" }).pipe(Effect.orDie),
  )
  return Effect.fn("compile")(function* (source: string) {
    const made = yield* bundle(
      ENTRY,
      { plugins: [alone(source)] },
      { format: "cjs", exports: "named" },
    ).pipe(Effect.result)
    return made._tag === "Failure"
      ? { html: null, problem: reasonOf(made.failure) }
      : { html: documentOf(yield* runtime, made.success), problem: null }
  })
})
