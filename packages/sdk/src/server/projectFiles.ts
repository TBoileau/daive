import { Effect, Schema } from "effect"
import { Failure } from "../plugin/index.ts"
import { ProjectFiles } from "./services.ts"

/** One word that names a file, a branch or a folder: `ENG-12 The cart` is `eng-12-the-cart`. */
export const slugOf = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50)
    .replace(/-+$/, "")

/** How something is written in a file. */
export interface FileFormat<A> {
  /** `.json` */
  readonly extension: string
  readonly decode: (content: string) => Effect.Effect<A, Failure>
  readonly encode: (value: A) => Effect.Effect<string, Failure>
}

/** Things of one kind kept in the project, a file for each: `daive/hooks/<id>.json`. */
export const openFiles = Effect.fn("openFiles")(function* <A>(
  folder: string,
  { extension, decode, encode }: FileFormat<A>,
) {
  const files = yield* (yield* ProjectFiles).open(folder, extension)
  const read = (file: string, content: string) =>
    decode(content).pipe(Effect.mapError((failure) => Failure.of(`${file}: ${failure.message}`)))
  return {
    all: Effect.gen(function* () {
      const [found, problems] = yield* Effect.partition(
        yield* files.all,
        ({ name, file, content, version }) =>
          read(file, content).pipe(
            Effect.map((value) => ({ id: name, file, content, version, value })),
            Effect.mapError(({ reason }) => ({ file, problem: reason })),
          ),
      )
      return { found, problems }
    }),
    find: Effect.fnUntraced(function* (id: string) {
      const { file, content } = yield* files.read(id)
      return yield* read(file, content)
    }),
    /** Under a name I gave it, over the version `was`; `null` for a new one. */
    put: Effect.fnUntraced(function* (id: string, value: A, was: string | null) {
      yield* files.write(id, yield* encode(value), was)
    }),
    /** Under `id` over the version `was`, or a new one made from `name` and not among `reserved`. Gives the id. */
    save: Effect.fnUntraced(function* (
      id: string | null,
      was: string | null,
      name: string,
      value: A,
      reserved: ReadonlyArray<string> = [],
    ) {
      const content = yield* encode(value)
      if (id !== null) {
        yield* files.write(id, content, was ?? "")
        return id
      }
      const taken = new Set([...reserved, ...(yield* files.all).map((file) => file.name)])
      const base = slugOf(name)
      if (base === "") return yield* Failure.of("Its name needs a letter or a digit.")
      let free = base
      for (let n = 2; taken.has(free); n += 1) free = `${base}-${n}`
      yield* files.write(free, content, null)
      return free
    }),
    remove: files.remove,
  }
})

export const openJsonFiles = <A, I>(folder: string, schema: Schema.Codec<A, I>) => {
  const Kept = Schema.fromJsonString(Schema.toCodecJson(schema), { space: 2 })
  return openFiles<A>(folder, {
    extension: ".json",
    decode: (content) =>
      Schema.decodeUnknownEffect(Kept)(content).pipe(Effect.mapError(Failure.from)),
    encode: (value) =>
      Schema.encodeEffect(Kept)(value).pipe(
        Effect.map((text) => `${text}\n`),
        Effect.mapError(Failure.from),
      ),
  })
}
