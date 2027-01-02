import { askedBy, Failure, type TemplateInfo, type TemplateValues } from "@daive/sdk/plugin"
import {
  Changes,
  type Contracts,
  Documents,
  openJsonFiles,
  subjectContract,
} from "@daive/sdk/server"
import {
  filledBy,
  ITEM_ID,
  readSpaceView,
  type Subject,
  spaceView,
  type View,
} from "@daive/sdk/work"
import { Effect, Schema } from "effect"
import {
  type ComposedSpace,
  HOME_PAGE,
  ORCHESTRATOR_PAGE,
  OWN_PAGES,
  Space,
  type SpaceItem,
  type SpacePage,
  SpaceState,
} from "../../shared/spaces.ts"
import { SpacesMessages } from "../../shared/spacesMessages.ts"
import { keyedLock } from "../keyedLock.ts"
import { gridOf, type Placed } from "../work/grid.ts"
import type { Stores } from "../work/makeStores.ts"
import type { Templates } from "../work/makeTemplates.ts"
import { makeMembers } from "./makeMembers.ts"

/** One this computer knows nothing of: someone else made it, so nothing of it starts by itself. */
const UNKNOWN: SpaceState = {
  archived: false,
  standby: { since: 0, reason: null, sessions: [] },
  session: null,
  answers: {},
  orders: { critical: "", starts: [], accepts: [], limit: null },
  marks: {},
  spent: { used: 0, resetsAt: null },
  news: [],
  questions: [],
  templates: [],
  tracking: null,
  decisions: [],
}

/** The spaces: what the project keeps of them, and what this computer knows of each. */
export const makeSpaces = Effect.fn("makeSpaces")(function* ({
  contracts,
  stores,
  templates,
}: {
  readonly contracts: Contracts["Service"]
  readonly stores: Stores
  readonly templates: Templates
}) {
  const changes = yield* Changes
  const documents = yield* Documents
  const files = yield* openJsonFiles("spaces", Space)
  const kept = yield* documents.open("spaces", Schema.Record(Schema.String, SpaceState), {})
  const members = makeMembers({ contracts, stores })
  /** One change of a file at a time: each is made on what the last one left. */
  const inTurn = keyedLock()

  const stateOf = (id: string) =>
    Effect.map(kept.get, (all): SpaceState => (Object.hasOwn(all, id) ? all[id] : null) ?? UNKNOWN)
  const edit = (id: string, change: (state: SpaceState) => SpaceState) =>
    kept
      .update((all) => ({ ...all, [id]: change(all[id] ?? UNKNOWN) }))
      .pipe(Effect.andThen(changes.publish))
  const find = (id: string) =>
    Effect.mapError(files.read(id), () => Failure.of(`There is no space "${id}".`))
  const change = (id: string, next: (space: Space) => Effect.Effect<Space, Failure>) =>
    inTurn(id)(
      Effect.gen(function* () {
        const { value, version } = yield* find(id)
        yield* files.put(id, yield* next(value), version)
        yield* changes.publish
      }),
    )

  const pageOf = ({ pages }: Space, id: string) => {
    const found = pages.find((one) => one.id === id)
    return found === undefined
      ? Effect.fail(Failure.of(`This space has no page "${id}".`))
      : Effect.succeed(found)
  }

  /** What the space gives a template, and what it cannot. */
  const filled = Effect.fnUntraced(function* (
    id: string,
    space: Pick<Space, "subjects">,
    template: Pick<TemplateInfo, "inputs">,
    values: TemplateValues,
  ) {
    const { answers } = yield* stateOf(id)
    const about = yield* members.heldBy(space.subjects)
    return filledBy({ id, about, answers }, template, values)
  })
  /**
   * A template and what was chosen for it alone. What the space says is not kept with it: it
   * changes for all its pages at once. What nobody said yet is asked on the page.
   */
  const checkIn =
    (id: string): Templates["check"] =>
    (asked, values) =>
      Effect.gen(function* () {
        const template = (yield* templates.all).find((one) => one.id === asked)
        if (template === undefined) return yield* Failure.of(`There is no template "${asked}".`)
        const { value: space } = yield* find(id)
        const { given, missing } = yield* filled(id, space, template, values)
        if (missing.length > 0) {
          const unknown = Object.keys(values).find((name) => !Object.hasOwn(template.inputs, name))
          if (unknown !== undefined) {
            return yield* Failure.of(`"${asked}" does not take "${unknown}".`)
          }
          return { template, inputs: askedBy(template, values) }
        }
        const { inputs } = yield* templates.check(asked, { ...given, ...values })
        const chosen = Object.entries(inputs)
          .filter(([name]) => (values[name] ?? null) !== null)
          // All the items of a store: without it, the space would say its own.
          .map(([name, value]) => [name, values[name] === "" ? "" : value])
        return { template, inputs: Object.fromEntries(chosen) }
      })

  const grids = new Map<string, ReturnType<typeof gridOf>>()
  /** What is done to what is placed on a page: what was taken off is remembered with it. */
  const grid = (id: string, page: string) => {
    const key = `${id} ${page}`
    const known = grids.get(key)
    if (known !== undefined) return known
    const read = Effect.gen(function* () {
      const { value: space } = yield* find(id)
      return page === HOME_PAGE ? space.home : (yield* pageOf(space, page)).templates
    })
    const made = gridOf({
      ...{ templates, place: "space", check: checkIn(id), read },
      change: (next: (all: Placed) => Placed) =>
        change(id, (space) =>
          page === HOME_PAGE
            ? Effect.succeed({ ...space, home: next(space.home) })
            : Effect.map(pageOf(space, page), () => ({
                ...space,
                pages: space.pages.map((one) =>
                  one.id === page ? { ...one, templates: next(one.templates) } : one,
                ),
              })),
        ),
    })
    grids.set(key, made)
    return made
  }

  /** Each view and each entry once, and only the pages there are. */
  const settled = (given: ComposedSpace, pages: ReadonlyArray<SpacePage>): ComposedSpace => {
    const known = new Set([...OWN_PAGES, ...pages.map(({ id }) => id)])
    return {
      ...given,
      menu: [...new Set(given.menu)].filter((key) => key.startsWith("/") || known.has(key)),
      subjects: [...new Map(given.subjects.map((one) => [`${one.kind} ${one.id}`, one])).values()],
      views: [...new Map(given.views.map((one) => [`${one.store} ${one.view}`, one])).values()],
    }
  }
  const checkViews = (views: Space["views"]) =>
    Effect.forEach(
      views,
      ({ store, view }) =>
        readSpaceView(view) === null
          ? stores.view(store, view)
          : Failure.of("A space cannot be made of what a space holds."),
      { discard: true },
    )
  const viewIn = (
    { id, name }: { readonly id: string; readonly name: string },
    store: string,
    items: ReadonlyMap<string, SpaceItem>,
  ): View => {
    const ids = [...items.values()].flatMap((one) => (one.store === store ? [one.id] : []))
    return {
      ...{ id: spaceView(id, store), store, name: SpacesMessages.text("inSpace", { name }) },
      // A condition without a value asks nothing: then none must be in it, not all of them.
      conditions: [
        { field: ITEM_ID.name, operator: "is", values: ids.length > 0 ? ids : ["@none"] },
      ],
      ...{ builtIn: true, version: null },
    }
  }
  /** What each space holds in each store, as a view: what shows a store in a space shows this. */
  const views = {
    all: Effect.gen(function* () {
      const read = members.reader()
      const { found } = yield* files.all
      const infos = yield* stores.all
      const all = yield* Effect.forEach(found, ({ id, value }) =>
        Effect.map(members.of(value, read), (items) =>
          infos.map((store) => viewIn({ id, name: value.name }, store.id, items)),
        ),
      )
      return all.flat()
    }),
    find: Effect.fnUntraced(function* (id: string, store: string) {
      const { value } = yield* find(id)
      return viewIn({ id, name: value.name }, store, yield* members.of(value))
    }),
  }

  return {
    /** What each space gives to what it shows; those I am done with are left out. */
    given: Effect.gen(function* () {
      const all = yield* Effect.forEach(
        (yield* files.all).found,
        Effect.fnUntraced(function* ({ id, value: { name, icon, subjects } }) {
          const { archived, answers } = yield* stateOf(id)
          return archived
            ? []
            : [{ id, name, icon, about: yield* members.heldBy(subjects), answers }]
        }),
      )
      return all.flat()
    }),
    files: files.all,
    find,
    stateOf,
    edit,
    members,
    views,
    subjects: Effect.gen(function* () {
      const kinds = yield* contracts.sources(subjectContract)
      const all = yield* Effect.forEach(kinds, (kind) =>
        Effect.orElseSucceed(
          Effect.map(kind.all, (found) => found.map((one): Subject => ({ ...one, kind: kind.id }))),
          () => [],
        ),
      )
      return {
        kinds: kinds.map(({ id, name, icon }) => ({ id, name, icon })),
        subjects: all.flat(),
      }
    }),
    save: Effect.fn("spaces.save")(function* (
      id: string | null,
      was: string | null,
      given: ComposedSpace,
    ) {
      yield* checkViews(given.views)
      if (given.count.type === "view") yield* checkViews([given.count])
      if (id === null) {
        const made = yield* files.save(null, null, given.name, {
          ...settled(given, []),
          ...{ home: [], pages: [] },
        })
        // I made it: it starts at once. One under this name may have been here before.
        yield* edit(made, () => ({ ...UNKNOWN, standby: null }))
        return made
      }
      return yield* inTurn(id)(
        Effect.gen(function* () {
          const { value, version } = yield* find(id)
          const next = { ...value, ...settled(given, value.pages) }
          yield* files.put(id, next, was ?? version)
          yield* changes.publish
          return id
        }),
      )
    }),
    remove: Effect.fnUntraced(function* (id: string) {
      yield* find(id)
      yield* files.remove(id)
      yield* kept.update(({ [id]: _, ...others }) => others)
      yield* changes.publish
    }),
    savePage: Effect.fnUntraced(function* (
      id: string,
      page: string | null,
      given: Pick<SpacePage, "name" | "icon" | "whole">,
    ) {
      const whole =
        given.whole === null
          ? null
          : yield* Effect.map(
              checkIn(id)(given.whole.template, given.whole.inputs),
              ({ template, inputs }) => ({ template: template.id, inputs }),
            )
      const made = page ?? crypto.randomUUID().slice(0, 8)
      yield* change(
        id,
        Effect.fnUntraced(function* (space) {
          if (page !== null) yield* pageOf(space, page)
          const next = { ...given, whole }
          return page === null
            ? {
                ...space,
                pages: [...space.pages, { id: made, ...next, templates: [] }],
                // Before the orchestrator, which is of every space.
                menu: withPage(space.menu, made),
              }
            : {
                ...space,
                pages: space.pages.map((one) => (one.id === page ? { ...one, ...next } : one)),
              }
        }),
      )
      return made
    }),
    removePage: (id: string, page: string) =>
      change(id, (space) =>
        Effect.map(pageOf(space, page), () => ({
          ...space,
          pages: space.pages.filter((one) => one.id !== page),
          menu: space.menu.filter((key) => key !== page),
        })),
      ),
    grid,
    filled,
    answerInput: (id: string, key: string, value: Schema.Json) =>
      Effect.andThen(
        find(id),
        edit(id, (state) => ({ ...state, answers: { ...state.answers, [key]: value } })),
      ),
  }
})
export type Spaces = Effect.Success<ReturnType<typeof makeSpaces>>

const withPage = (menu: ReadonlyArray<string>, page: string) => {
  const at = menu.indexOf(ORCHESTRATOR_PAGE)
  return at === -1 ? [...menu, page] : menu.toSpliced(at, 0, page)
}
