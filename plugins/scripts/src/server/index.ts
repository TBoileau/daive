import { join } from "node:path"
import { defineServerPlugin, PluginContext, Runner, serveRunnableFiles } from "@daive/sdk/server"
import { Effect, Schema } from "effect"
import { ScriptsMessages } from "../shared/messages.ts"
import { scripts } from "../shared/plugin.ts"
import { SCRIPT, scriptHref } from "../shared/script.ts"
import { lookAt } from "./lookAt.ts"
import { runScript } from "./runScript.ts"

/** What answers the pages of the scripts, and runs them: each is a file of `daive/scripts`. */
export const answers = () =>
  scripts.rpcs.toLayer(
    Effect.gen(function* () {
      const { projectFolder } = yield* PluginContext
      const runner = yield* Runner
      const files = yield* serveRunnableFiles({
        ...{ id: SCRIPT, name: ScriptsMessages.text("script"), icon: "square-terminal" },
        ...{ folder: "scripts", extension: ".ts", opens: "/*---", closes: "---*/" },
        ...{ more: Schema.Struct({}), initial: {} },
        href: scriptHref,
        look: (script) => lookAt(projectFolder, script),
        run: ({ file }, { folder, item, event, inputs, variables, act, say }) =>
          runScript({
            ...{ folder, act, say },
            file: join(projectFolder, file),
            given: {
              ...{ inputs, variables },
              event:
                event === null
                  ? null
                  : { type: event.type, title: event.title, data: event.data ?? null },
              item:
                item === null
                  ? null
                  : { store: item.store, id: item.id, title: item.title, values: item.values },
            },
          }),
      })
      return {
        ListScripts: () => files.all,
        SaveScript: ({ id, was, script }) => files.save(id, was, script),
        RemoveScript: ({ id }) => files.remove(id),
        TryScript: Effect.fnUntraced(function* ({ id, inputs }) {
          const { href, outputs } = yield* runner.start({ kind: SCRIPT, id, inputs })
          // Its page says more than why it failed: it is given either way.
          return yield* Effect.match(outputs, {
            onSuccess: (gave) => ({ href, gave, problem: null }),
            onFailure: ({ reason }) => ({ href, gave: null, problem: reason }),
          })
        }),
      }
    }),
  )

export default defineServerPlugin(scripts, answers)
