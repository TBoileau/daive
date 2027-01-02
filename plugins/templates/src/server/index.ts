import { literal } from "@daive/sdk/i18n"
import { Failure } from "@daive/sdk/plugin"
import { readValue, refsOf } from "@daive/sdk/schema"
import {
  Changes,
  Contracts,
  Documents,
  defineServerPlugin,
  foundIn,
  openJsonFiles,
  Runner,
  runnableContract,
  serveReferences,
  serveTemplates,
  storeContract,
} from "@daive/sdk/server"
import { Clock, Effect, Exit, Result, Schema } from "effect"
import { catalogProblem, fieldsIn } from "../shared/catalog.ts"
import { unknownName } from "../shared/fill.ts"
import { TemplatesMessages } from "../shared/messages.ts"
import { misfits } from "../shared/misfits.ts"
import { NOTHING, Page, Shown, TAKEN as TAKEN_PAGES } from "../shared/page.ts"
import { templates } from "../shared/plugin.ts"
import { infoOf, type Template, templateHref } from "../shared/template.ts"
import { makeCompile } from "./compile.ts"
import { openTemplates } from "./files.ts"
import { readReactTypes } from "./reactTypes.ts"

const words = TemplatesMessages.text

const shownIn = (all: Readonly<Record<string, Shown>>, id: string) =>
  (Object.hasOwn(all, id) ? all[id] : undefined) ?? NOTHING

/** What answers the pages of the templates, and starts what fills them. */
export const answers = () =>
  templates.rpcs.toLayer(
    Effect.gen(function* () {
      const changes = yield* Changes
      const contracts = yield* Contracts
      const runner = yield* Runner
      const documents = yield* Documents
      const shown = yield* documents.open("shown", Schema.Record(Schema.String, Shown), {})
      const files = yield* openTemplates()
      const pages = yield* openJsonFiles("pages", Page)
      yield* serveReferences({
        ...{ prefix: "template", name: words("template"), icon: "blocks" },
        all: Effect.map(files.all, ({ templates }) =>
          templates.map(({ id, name, description, icon }) => ({
            ...{ id, title: name, href: templateHref(id), state: null, icon, tint: null },
            detail: description === "" ? null : literal(description),
          })),
        ),
        read: Effect.fnUntraced(function* (id) {
          const { file, kind, name, description, catalog, fields, source } = yield* foundIn(
            (yield* files.all).templates,
            id,
          )
          const head = JSON.stringify(
            { id, file, kind, name, description, catalog, fields },
            null,
            2,
          )
          return `${head}\n\n${source}`
        }),
      })
      yield* serveTemplates({
        id: "templates",
        all: Effect.map(files.all, ({ templates }) =>
          templates.flatMap((one) =>
            one.catalog === null ? [] : [infoOf(one.id, one, one.catalog)],
          ),
        ),
      })
      const compile = yield* makeCompile()
      const scope = yield* Effect.scope
      /** The run each page waits for; `null` while it starts. */
      const running = new Map<string, string | null>()

      /** Why a template cannot be shown; `null` when it can. */
      const problemOf = Effect.fnUntraced(function* (template: Template) {
        const { kind, source, catalog } = template
        let { fields } = template
        if (catalog !== null) {
          const served = yield* contracts.sources(storeContract)
          const stores = yield* Effect.forEach(served, ({ info }) => info)
          const wrong = catalogProblem(catalog, stores)
          if (wrong !== null) return wrong
          fields = fieldsIn(catalog, stores)
        }
        if (kind === "view") return (yield* compile(source)).problem
        // What a schema of the project names is not known here: the page reads it.
        if (refsOf(fields).length > 0) return null
        return yield* Effect.try({
          try: () => {
            const name = unknownName(source, fields)
            return name === null ? null : words("unknownName", { name })
          },
          catch: Failure.from,
        }).pipe(Effect.catch(({ reason }) => Effect.succeed(reason)))
      })

      /** What its script does not give that its template needs. */
      const missingIn = Effect.fnUntraced(function* ({ template, script }: Page) {
        const { name, fields, catalog } = yield* files.find(template)
        if (catalog !== null)
          return yield* new Failure({ reason: words("filledByStores", { name }) })
        const kind = (yield* contracts.sources(runnableContract)).find(
          ({ id }) => id === script.kind,
        )
        const found =
          kind && (yield* kind.list).runnables.find((runnable) => runnable.id === script.id)
        if (found === undefined) {
          return yield* Failure.of(`There is no ${script.kind} "${script.id}".`)
        }
        if (found.on.length > 0)
          return yield* new Failure({ reason: words("worksOnItem", { name: found.name }) })
        return misfits(found.outputs, fields)
      })

      /** Pages fill it with what their script gives: they would show nothing any more. */
      const refuseShown = Effect.fnUntraced(function* (id: string) {
        const users = (yield* pages.all).found.filter(({ value }) => value.template === id)
        if (users.length > 0) {
          const names = users.map(({ value }) => value.name).join(", ")
          return yield* new Failure({ reason: words("usedByPages", { pages: names }) })
        }
      })

      const settle = Effect.fnUntraced(function* (
        id: string,
        href: string,
        exit: Exit.Exit<Schema.Json, Failure>,
      ) {
        running.delete(id)
        const at = yield* Clock.currentTimeMillis
        yield* shown.update((all) => ({
          ...all,
          [id]: Exit.isSuccess(exit)
            ? { given: { at, data: exit.value }, href, problem: null }
            : { ...shownIn(all, id), href, problem: Failure.reasonOf(exit.cause) },
        }))
        yield* changes.publish
      })

      return {
        ListTemplates: () => files.all,
        SaveTemplate: Effect.fnUntraced(function* ({ id, was, template: given }) {
          // What the stores give is not described by hand.
          const template = given.catalog === null ? given : { ...given, fields: [], example: {} }
          const example = readValue(template.fields, template.example)
          // What it says of a schema of the project is not known here: the page reads it.
          if (refsOf(template.fields).length === 0 && Result.isFailure(example)) {
            const { message } = example.failure
            return yield* new Failure({ reason: words("exampleWrong", { reason: message }) })
          }
          if (id !== null && template.catalog !== null) yield* refuseShown(id)
          return {
            id: yield* files.save(id, was, template),
            problem: yield* problemOf(template),
          }
        }),
        RemoveTemplate: Effect.fnUntraced(function* ({ id }) {
          yield* refuseShown(id)
          yield* files.remove(id)
        }),
        DrawView: ({ source }) => compile(source),
        ReadReactTypes: () => readReactTypes,
        ListPages: () =>
          Effect.map(pages.all, ({ found, problems }) => ({
            pages: found
              .map(({ id, file, version, value }) => ({ id, file, version, ...value }))
              .toSorted((a, b) => a.name.localeCompare(b.name)),
            problems,
          })),
        SavePage: Effect.fnUntraced(function* ({ id, was, page }) {
          const missing = yield* missingIn(page)
          return { id: yield* pages.save(id, was, page.name, page, TAKEN_PAGES), missing }
        }),
        RemovePage: Effect.fnUntraced(function* ({ id }) {
          yield* pages.remove(id)
          yield* shown.update(({ [id]: _, ...others }) => others)
        }),
        ReadPage: ({ id }) =>
          Effect.map(shown.get, (all) => ({
            ...shownIn(all, id),
            ...(running.has(id) ? { href: running.get(id) ?? null } : {}),
            running: running.has(id),
          })),
        StartPage: Effect.fnUntraced(function* ({ id, inputs }) {
          const page = yield* pages.find(id)
          const missing = yield* missingIn(page)
          const [first] = missing
          if (first !== undefined) return yield* new Failure({ reason: first })
          if (running.has(id)) return yield* new Failure({ reason: words("alreadyRuns") })
          running.set(id, null)
          // Here, and not in what waits for it: who asks is known in this request alone.
          const { href, outputs } = yield* runner
            .start({ ...page.script, inputs })
            .pipe(Effect.onError(() => Effect.sync(() => void running.delete(id))))
          running.set(id, href)
          yield* outputs.pipe(
            Effect.exit,
            Effect.flatMap((exit) => settle(id, href, exit)),
            Effect.forkIn(scope),
          )
          yield* changes.publish
          return { href }
        }),
      }
    }),
  )

export default defineServerPlugin(templates, answers)
