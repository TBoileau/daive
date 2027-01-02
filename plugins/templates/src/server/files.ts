import { Failure } from "@daive/sdk/plugin"
import { WrittenFields } from "@daive/sdk/schema"
import { type Headed, headedFormat, openFiles } from "@daive/sdk/server"
import { Effect, Schema } from "effect"
import { Catalog } from "../shared/catalog.ts"
import { TemplatesMessages } from "../shared/messages.ts"
import { type ListedTemplate, TAKEN, type Template, type TemplateKind } from "../shared/template.ts"

type Head = Pick<Template, "name" | "description" | "icon" | "fields" | "example" | "catalog">

const WrittenHead = Schema.Struct({
  name: Schema.NonEmptyString,
  description: Schema.optionalKey(Schema.String),
  icon: Schema.optionalKey(Schema.NullOr(Schema.String)),
  fields: Schema.optionalKey(WrittenFields),
  example: Schema.optionalKey(Schema.Record(Schema.String, Schema.Json)),
  catalog: Schema.optionalKey(Schema.NullOr(Catalog)),
})
const initial: Head = {
  ...{ name: "", description: "", icon: null, fields: [], example: {} },
  catalog: null,
}
const head = WrittenHead as unknown as Schema.Codec<Partial<Head>, unknown>

/** The templates of the project: each says what its data are at the top of its own file. */
export const openTemplates = Effect.fn("openTemplates")(function* () {
  const folders = {
    view: yield* openFiles<Headed<Head>>(
      "templates",
      headedFormat({ extension: ".tsx", head, initial, opens: "/*---", closes: "---*/" }),
    ),
    text: yield* openFiles<Headed<Head>>(
      "templates",
      headedFormat({ extension: ".md", head, initial }),
    ),
  }
  const listed = (kind: TemplateKind) =>
    Effect.map(folders[kind].all, ({ found, problems }) => ({
      problems,
      found: found.map(
        ({ id, file, version, value: { head, body } }): ListedTemplate => ({
          ...{ id, file, version, kind, ...head, source: body },
        }),
      ),
    }))

  const all = Effect.gen(function* () {
    const [views, texts] = [yield* listed("view"), yield* listed("text")]
    const taken = new Set(views.found.map(({ id }) => id))
    return {
      templates: [...views.found, ...texts.found.filter(({ id }) => !taken.has(id))].toSorted(
        (a, b) => a.name.localeCompare(b.name),
      ),
      problems: [
        ...views.problems,
        ...texts.problems,
        ...texts.found
          .filter(({ id }) => taken.has(id))
          .map(({ id, file }) => ({
            file,
            problem: TemplatesMessages.text("sameName", { file: `daive/templates/${id}.tsx` }),
          })),
      ],
    }
  })
  const find = Effect.fnUntraced(function* (id: string) {
    const found = (yield* all).templates.find((one) => one.id === id)
    return found ?? (yield* Failure.of(`There is no template "${id}".`))
  })

  return {
    all,
    find,
    save: Effect.fnUntraced(function* (
      id: string | null,
      was: string | null,
      { kind, source, ...head }: Template,
    ) {
      // A file changes, never its kind: it would be another file.
      if (id !== null && (yield* find(id)).kind !== kind) {
        return yield* Failure.of("A view cannot become a text, nor a text a view.")
      }
      const taken = (yield* all).templates.map((one) => one.id)
      return yield* folders[kind].save(id, was, head.name, { head, body: source }, [
        ...TAKEN,
        ...taken,
      ])
    }),
    remove: Effect.fnUntraced(function* (id: string) {
      yield* folders[(yield* find(id)).kind].remove(id)
    }),
  }
})
