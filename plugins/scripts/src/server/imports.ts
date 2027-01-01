import { stripTypeScriptTypes } from "node:module"
import { init, parse } from "es-module-lexer"

/** What gives a way to run a file that no import names. */
const LOADERS = new Set(["cluster", "module", "vm", "worker_threads"])
const LOADS = /\b(?:require|getBuiltinModule|eval|Function)\s*\(/

/** All a script imports by name, and the first way it has to run what is not in these. */
export const importsIn = async (file: string, content: string) => {
  const names: Array<string> = []
  let unseen: string | null = null
  if (file.endsWith(".json")) return { names, unseen }
  try {
    await init
    // As it runs: a type is imported from nowhere.
    const code = /\.[cm]?ts$/.test(file) ? stripTypeScriptTypes(content) : content
    const [imports] = parse(code)
    for (const { n: name, d: dynamic } of imports) {
      // `import.meta`
      if (dynamic === -2) continue
      if (name === undefined) unseen ??= "import()"
      else if (LOADERS.has(name.replace(/^node:/, ""))) unseen ??= name
      else names.push(name)
    }
    unseen ??= LOADS.exec(code)?.[0].replace(/\s*\($/, "()") ?? null
  } catch {
    // It would not run either.
    unseen ??= file.slice(file.lastIndexOf("/") + 1)
  }
  return { names, unseen }
}
