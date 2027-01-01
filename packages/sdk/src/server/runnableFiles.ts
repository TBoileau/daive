import { Effect, Schema, Struct } from "effect"
import type { Text } from "../i18n/index.ts"
import { Failure } from "../plugin/index.ts"
import { WrittenFields } from "../schema/index.ts"
import { EMPTY_HEAD, RunnableHead, type RunnableKindInfo } from "../work/index.ts"
import { Contracts } from "./Contracts.ts"
import { type Headed, headedFormat } from "./headedFormat.ts"
import { openFiles } from "./projectFiles.ts"
import { type RunContext, runnableContract, serveRunnables } from "./work.ts"

/** As it is at the top of a file: only its name is asked for. */
const WrittenHead = Schema.Struct({
  ...RunnableHead.fields,
  inputs: WrittenFields,
  outputs: WrittenFields,
})
  .mapFields(Struct.map(Schema.optionalKey))
  .mapFields(Struct.assign({ name: RunnableHead.fields.name }))

export interface RunnableFilesOptions<More extends object> extends RunnableKindInfo {
  /** In `daive`: `agents`. */
  readonly folder: string
  readonly extension: string
  readonly opens?: string | undefined
  readonly closes?: string | undefined
  /** What the head of this kind says besides what every one does. */
  readonly more: Schema.Codec<More, unknown> & { readonly fields: Schema.Struct.Fields }
  readonly initial: More
  readonly href: (id: string) => string
  /**
   * What its file does not show: a mark of all it runs, and why only a person may start it. Its own
   * version is the mark without it.
   */
  readonly look?: (file: {
    readonly file: string
    readonly source: string
    readonly version: string
  }) => Effect.Effect<{ readonly digest: string; readonly neverAlone: Text | null }>
  readonly run: (
    one: RunnableHead & More & { readonly file: string; readonly source: string },
    context: RunContext,
  ) => Effect.Effect<unknown, Failure>
}

/** Things that run, each in a file of the project that says at its top what it takes and may do. */
export const serveRunnableFiles = Effect.fn("serveRunnableFiles")(function* <More extends object>(
  options: RunnableFilesOptions<More>,
) {
  const { id: kind, name, icon, folder, extension, href, run } = options
  const { look = ({ version }) => Effect.succeed({ digest: version, neverAlone: null }) } = options
  const contracts = yield* Contracts
  // As those of every kind: what is not said is at its initial value.
  const more = Schema.Struct(options.more.fields).mapFields(Struct.map(Schema.optionalKey))
  const files = yield* openFiles<Headed<RunnableHead & More>>(
    folder,
    headedFormat<RunnableHead & More>({
      extension,
      opens: options.opens,
      closes: options.closes,
      head: WrittenHead.mapFields(Struct.assign(more.fields)) as unknown as Schema.Codec<
        Partial<RunnableHead & More>,
        unknown
      >,
      initial: { ...EMPTY_HEAD, ...options.initial },
    }),
  )

  const all = Effect.gen(function* () {
    const { found, problems } = yield* files.all
    const looked = yield* Effect.forEach(
      found,
      ({ id, file, version, value: { head, body } }) =>
        Effect.map(look({ file, version, source: body }), (seen) => ({
          ...{ id, file, version, ...head, source: body, ...seen },
        })),
      { concurrency: 8 },
    )
    return { found: looked, problems }
  })

  yield* serveRunnables({
    ...{ id: kind, name, icon },
    list: Effect.map(all, ({ found, problems }) => ({
      problems,
      runnables: found.map((one) => ({
        ...{ id: one.id, name: one.name, description: one.description },
        ...{ icon: one.icon, tint: one.tint, on: one.on, inputs: one.inputs },
        ...{ outputs: one.outputs, actions: one.actions, offered: one.offered, tool: one.tool },
        ...{ digest: one.digest, neverAlone: one.neverAlone, href: href(one.id) },
      })),
    })),
    run: Effect.fnUntraced(function* (id, context) {
      const { found } = yield* files.all
      const one = found.find((file) => file.id === id)
      if (one === undefined) return yield* Failure.of(`There is no ${folder}/${id}${extension}.`)
      const { head, body } = one.value
      const { digest } = yield* look({ file: one.file, version: one.version, source: body })
      if (digest !== context.digest) {
        return yield* Failure.of(`${one.file} changed after it was started: start it again.`)
      }
      return yield* run({ ...head, file: one.file, source: body }, context)
    }),
  })

  return {
    all,
    /** Under `id` over the version `was`, or a new one. Gives its id. */
    save: Effect.fnUntraced(function* (
      id: string | null,
      was: string | null,
      { source, ...head }: RunnableHead & More & { readonly source: string },
    ) {
      if (head.tool !== null) {
        // Claude could not tell them apart.
        for (const other of yield* contracts.sources(runnableContract)) {
          const same = (yield* other.list).runnables.find(
            (one) => one.tool?.name === head.tool?.name && !(other.id === kind && one.id === id),
          )
          if (same !== undefined) {
            return yield* Failure.of(`${same.name} is already the tool "${head.tool.name}".`)
          }
        }
      }
      return yield* files.save(id, was, head.name, {
        head: head as unknown as RunnableHead & More,
        body: source,
      })
    }),
    remove: files.remove,
  }
})
