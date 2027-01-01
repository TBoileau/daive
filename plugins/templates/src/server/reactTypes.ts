import { readFile } from "node:fs/promises"
import { createRequire } from "node:module"
import { dirname, join } from "node:path"
import { Failure } from "@daive/sdk/plugin"
import { Effect } from "effect"

const FILES = [
  { specifier: "react", from: "react", file: "index.d.ts" },
  { specifier: "react/global", from: "react", file: "global.d.ts" },
  { specifier: "react/jsx-runtime", from: "react", file: "jsx-runtime.d.ts" },
  { specifier: "csstype", from: "csstype", file: "index.d.ts" },
]

/** The types of React, as an editor in the page is given them. */
export const readReactTypes = Effect.tryPromise({
  try: async () => {
    const react = createRequire(import.meta.url).resolve("@types/react/package.json")
    const folders: Readonly<Record<string, string>> = {
      react: dirname(react),
      // It is beside React's, not beside this plugin.
      csstype: dirname(createRequire(react).resolve("csstype/package.json")),
    }
    return Promise.all(
      FILES.map(async ({ specifier, from, file }) => ({
        specifier,
        path: `/node_modules/${from === "react" ? "@types/react" : from}/${file}`,
        content: await readFile(join(folders[from] ?? "", file), "utf8"),
      })),
    )
  },
  catch: Failure.from,
})
