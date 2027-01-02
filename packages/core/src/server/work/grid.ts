import {
  Failure,
  type TemplateInfo,
  type TemplatePlace,
  type TemplateValues,
} from "@daive/sdk/plugin"
import type { HomeCell } from "@daive/sdk/work"
import { addedToGrid, settledGrid } from "@daive/ui/model"
import { Effect } from "effect"
import type { HomePlace, HomeTemplate } from "../../shared/home.ts"
import type { Templates } from "./makeTemplates.ts"

export type Placed = ReadonlyArray<HomeTemplate>

/** Those of `all`, each where the grid has it: one that is not in the grid goes. */
const inGrid = (
  all: Placed,
  places: ReadonlyArray<HomePlace>,
  leastOf?: Parameters<typeof settledGrid>[1],
): Placed =>
  settledGrid(places, leastOf).flatMap((place) => {
    const one = all.find(({ id }) => id === place.id)
    return one === undefined ? [] : [{ ...one, ...place }]
  })

/** `all`, and one more where there is room. */
export const withOne = (
  all: Placed,
  one: Omit<HomeTemplate, keyof HomeCell>,
  { size }: TemplateInfo,
) => inGrid([...all, { ...one, x: 0, y: 0, ...size }], addedToGrid(all, one.id, size))

/** How many of those I took away can be put back. */
const REMEMBERED = 20

/** What is done to templates placed in a grid, whoever keeps them: my home page, a page of a space. */
export const gridOf = ({
  templates,
  place: where,
  check,
  read,
  change,
}: {
  readonly templates: Templates
  readonly place: TemplatePlace
  readonly check: Templates["check"]
  readonly read: Effect.Effect<Placed, Failure>
  readonly change: (next: (all: Placed) => Placed) => Effect.Effect<void, Failure>
}) => {
  let removed: Placed = []
  const find = Effect.fnUntraced(function* (id: string) {
    const found = (yield* read).find((one) => one.id === id)
    return found ?? (yield* Failure.of(`Nothing on this page is "${id}".`))
  })
  const leastOf = Effect.map(templates.all, (all) => {
    const least = new Map(all.map((one) => [one.id, one.least]))
    return (on: Placed) => (id: string) =>
      least.get(on.find((one) => one.id === id)?.template ?? "") ?? { w: 1, h: 1 }
  })
  return {
    place: Effect.fnUntraced(function* (
      asked: string,
      values: TemplateValues,
      at: HomeCell | null,
    ) {
      const { template, inputs } = yield* check(asked, values)
      if (!template.places.includes(where)) {
        return yield* Failure.of(`"${asked}" is not for this page.`)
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
      const { inputs } = yield* check((yield* find(id)).template, values)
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
  }
}
