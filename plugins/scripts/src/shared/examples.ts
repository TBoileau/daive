import type { Script } from "./script.ts"

const textOf = (body: string, takes: string) => `import { defineScript } from "@daive/sdk/script"

export default defineScript(async ({ ${takes} }) => {
${body}
})
`

/** What a new script may start from: each works as it is, whatever the plugins of the project. */
export const EXAMPLES = [
  { id: "hello", script: { source: textOf('  log("Hello")', "log") } },
  {
    id: "result",
    script: {
      inputs: [{ name: "words", label: "Words", required: true, type: { kind: "text" } }],
      outputs: [{ name: "count", label: "Count", required: true, type: { kind: "number" } }],
      source: textOf(
        "  const count = inputs.words.split(/\\s+/).filter(Boolean).length\n  return { count }",
        "inputs",
      ),
    },
  },
  {
    id: "web",
    script: {
      inputs: [{ name: "address", label: "Address", required: true, type: { kind: "text" } }],
      source: textOf(
        `  const answer = await fetch(inputs.address)
  if (!answer.ok) throw new Error(\`It answered \${answer.status}\`)
  log(await answer.text())`,
        "inputs, log",
      ),
    },
  },
] as const satisfies ReadonlyArray<{ readonly id: string; readonly script: Partial<Script> }>
