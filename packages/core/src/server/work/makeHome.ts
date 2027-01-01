import { Failure, type TemplateInfo, type TemplateValues } from "@daive/sdk/plugin"
import { Documents } from "@daive/sdk/server"
import type { HomeCell } from "@daive/sdk/work"
import { addedToGrid, settledGrid } from "@daive/ui/model"
import { Effect, Schema, Semaphore } from "effect"
import { type HomePlace, HomeTemplate } from "../../shared/home.ts"
import type { Templates } from "./makeTemplates.ts"

type Kept = ReadonlyArray<HomeTemplate>

/** Those of `all`, each where the grid has it: one that is not in the grid goes. */
const inGrid = (
  all: Kept,
  places: ReadonlyArray<HomePlace>,
  leastOf?: Parameters<typeof settledGrid>[1],
): Kept =>
  settledGrid(places, leastOf).flatMap((place) => {
    const one = all.find(({ id }) => id === place.id)
    return one === undefined ? [] : [{ ...one, ...place }]
  })

const withOne = (all: Kept, one: Omit<HomeTemplate, keyof HomeCell>, { size }: TemplateInfo) =>
  inGrid([...all, { ...one, x: 0, y: 0, ...size }], addedToGrid(all, one.id, size))

/** The home page as Daive makes it: the templates that ask to be there. */
const first = (templates: ReadonlyArray<TemplateInfo>): Kept =>
  templates.reduce<Kept>(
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

/** How many of those I took away can be put back. */
const REMEMBERED = 20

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
  let removed: Kept = []

  // One change at a time: the page would be made again in the middle of one.
  const changing = yield* Semaphore.make(1)
  const change = Effect.fnUntraced(function* (next: (all: Kept) => Kept) {
    // Once it is mine, what Daive would make of it is not worth reading the whole catalog.
    const made = (yield* kept.get) === null ? first(yield* templates.all) : []
    yield* kept.update((all) => next(all ?? made))
    yield* publish
  }, changing.withPermits(1))
  const read = Effect.gen(function* () {
    const all = yield* kept.get
    return { templates: all ?? first(yield* templates.all), mine: all !== null }
  })
  const find = Effect.fnUntraced(function* (id: string) {
    const found = (yield* read).templates.find((one) => one.id === id)
    return found ?? (yield* Failure.of(`Nothing on the home page is "${id}".`))
  })
  const leastOf = Effect.map(templates.all, (all) => {
    const least = new Map(all.map((one) => [one.id, one.least]))
    return (on: Kept) => (id: string) =>
      least.get(on.find((one) => one.id === id)?.template ?? "") ?? { w: 1, h: 1 }
  })

  return {
    read,
    place: Effect.fnUntraced(function* (
      asked: string,
      values: TemplateValues,
      at: HomeCell | null,
    ) {
      const { template, inputs } = yield* templates.check(asked, values)
      if (!template.places.includes("home")) {
        return yield* Failure.of(`"${asked}" is not for the home page.`)
      }
      const id = crypto.randomUUID()
      const one = { id, template: template.id, name: template.name, inputs }
      if (at === null) {
        yield* change((all) => withOne(all, one, template))
        return id
      }
      const least = yield* leastOf
      yield* change((all) => {
        // First, for the others to make room for it.
        const next = [{ ...one, ...at }, ...all]
        return inGrid(next, next, least(next))
      })
      return id
    }),
    setInputs: Effect.fnUntraced(function* (id: string, values: TemplateValues) {
      const { inputs } = yield* templates.check((yield* find(id)).template, values)
      yield* change((all) => all.map((one) => (one.id === id ? { ...one, inputs } : one)))
    }),
    /** One that is not among them stays where it is. */
    arrange: Effect.fnUntraced(function* (places: ReadonlyArray<HomePlace>) {
      const least = yield* leastOf
      const moved = new Set(places.map(({ id }) => id))
      yield* change((all) =>
        inGrid(
          all,
          // First those that move, for the others to make room for them.
          [...places, ...all.filter(({ id }) => !moved.has(id))],
          least(all),
        ),
      )
    }),
    takeOff: Effect.fnUntraced(function* (id: string) {
      removed = [...removed, yield* find(id)].slice(-REMEMBERED)
      yield* change((all) => {
        const others = all.filter((one) => one.id !== id)
        return inGrid(others, others)
      })
    }),
    putBack: Effect.fnUntraced(function* (id: string) {
      const one = removed.find((other) => other.id === id)
      if (one === undefined) return yield* Failure.of("It was taken away too long ago.")
      yield* change((all) => {
        const next = [one, ...all.filter((other) => other.id !== id)]
        return inGrid(next, next)
      })
    }),
    reset: Effect.andThen(
      kept.update(() => null),
      publish,
    ).pipe(changing.withPermits(1)),
  }
})
export type Home = Effect.Success<ReturnType<typeof makeHome>>
