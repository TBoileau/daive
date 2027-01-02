import type { TemplateInfo } from "@daive/sdk/plugin"
import { Documents } from "@daive/sdk/server"
import { Effect, Schema, Semaphore } from "effect"
import { HomeTemplate } from "../../shared/home.ts"
import { gridOf, type Placed, withOne } from "./grid.ts"
import type { Templates } from "./makeTemplates.ts"

/** The home page as Daive makes it: the templates that ask to be there. */
const first = (templates: ReadonlyArray<TemplateInfo>): Placed =>
  templates.reduce<Placed>(
    (all, template) =>
      template.atHome === null
        ? all
        : withOne(
            all,
            {
              ...{ id: template.id, template: template.id, name: template.name },
              inputs: template.atHome,
            },
            template,
          ),
    [],
  )

/** My home page in this project. It is the one Daive makes until I change it. */
export const makeHome = Effect.fn("makeHome")(function* ({
  templates,
  publish,
}: {
  readonly templates: Templates
  readonly publish: Effect.Effect<void>
}) {
  const documents = yield* Documents
  const kept = yield* documents.open("home", Schema.NullOr(Schema.Array(HomeTemplate)), null)

  // One change at a time: the page would be made again in the middle of one.
  const changing = yield* Semaphore.make(1)
  const change = Effect.fnUntraced(function* (next: (all: Placed) => Placed) {
    // Once it is mine, what Daive would make of it is not worth reading the whole catalog.
    const made = (yield* kept.get) === null ? first(yield* templates.all) : []
    yield* kept.update((all) => next(all ?? made))
    yield* publish
  }, changing.withPermits(1))
  const read = Effect.gen(function* () {
    const all = yield* kept.get
    return { templates: all ?? first(yield* templates.all), mine: all !== null }
  })

  return {
    read,
    ...gridOf({
      ...{ templates, place: "home", check: templates.check, change },
      read: Effect.map(read, (home) => home.templates),
    }),
    reset: Effect.andThen(
      kept.update(() => null),
      publish,
    ).pipe(changing.withPermits(1)),
  }
})
export type Home = Effect.Success<ReturnType<typeof makeHome>>
