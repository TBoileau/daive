import type { TemplateInfo, TemplateValues } from "@daive/sdk/plugin"
import { askedBy, onceKey } from "@daive/sdk/plugin"
import { navigate, pluginClient, useLoadable, useRun } from "@daive/sdk/web"
import { chosenIn, HOME_HREF, WORK } from "@daive/sdk/work"
import { useAtom } from "@effect/atom-react"
import { Atom } from "effect/reactivity"
import { useEffect } from "react"
import { type ListedSpace, NEW_SPACE, SPACES, spaces } from "../../shared/spaces.ts"

export const client = pluginClient(spaces)

export const spacesAtom = client.query("ListSpaces", undefined)
/** They change with the plugins that have them: each says so through the spaces. */
export const subjectsAtom = client.query("ListSubjects", undefined, {
  reactivityKeys: [SPACES, WORK],
})
export const deskAtom = Atom.family((id: string) => client.query("ReadDesk", { id }))
/** What is typed for an orchestrator and not sent yet. */
export const draftAtom = Atom.family((_id: string) => Atom.keepAlive(Atom.make("")))

export const activeOf = (all: ReadonlyArray<ListedSpace>) => all.filter(({ archived }) => !archived)

/** The address is not always in a space while I am: its menu leads to pages of Daive too. */
const KEPT = "daive.space"
const inSpaceAtom = Atom.keepAlive(
  Atom.make<string | null>(
    typeof sessionStorage === "undefined" ? null : sessionStorage.getItem(KEPT),
  ),
)

const spaceAt = (path: string) => {
  if (path === NEW_SPACE || path === `/${SPACES}`) return null
  const [, plugin, id] = path.split("/")
  return plugin === SPACES && id !== undefined ? decodeURIComponent(id) : undefined
}

/** The space I am in, from one of its pages until I leave it. */
export const useCurrentSpace = (path: string) => {
  const [kept, keep] = useAtom(inSpaceAtom)
  const { value } = useLoadable(spacesAtom)
  const said = spaceAt(path)
  const id = said === undefined ? kept : said
  useEffect(() => {
    if (id === kept) return
    keep(id)
    if (id === null) sessionStorage.removeItem(KEPT)
    else sessionStorage.setItem(KEPT, id)
  }, [id, kept, keep])
  const space = activeOf(value?.spaces ?? []).find((one) => one.id === id)
  return {
    space,
    leave: () => {
      keep(null)
      sessionStorage.removeItem(KEPT)
      navigate(HOME_HREF)
    },
  }
}

/** Answers for the whole space what one of its templates asks. */
export const useAnswerInputs = (id: string) => {
  const { run, pending } = useRun(client.mutation("AnswerInput"))
  return {
    pending,
    answer: async ({ inputs }: Pick<TemplateInfo, "inputs">, values: TemplateValues) => {
      for (const [name, value] of Object.entries(values)) {
        const input = inputs[name]
        const key = input === undefined ? null : onceKey(input)
        if (key === null || value === null) continue
        if ((await run({ payload: { id, key, value } })) === null) return false
      }
      return true
    },
  }
}

/**
 * Keeps what was said of a template: what is the same for the whole space with the space, unless it
 * has another answer already, and the rest with `keep`.
 */
export const useKeepInputs = (space: ListedSpace) => {
  const { answer } = useAnswerInputs(space.id)
  return async (
    info: TemplateInfo,
    values: TemplateValues,
    keep: (own: TemplateValues) => Promise<boolean>,
  ) => {
    const isShared = (name: string) => {
      const input = info.inputs[name]
      const key = input === undefined ? null : onceKey(input)
      return key !== null && space.answers[key] === undefined
    }
    const said = Object.entries(chosenIn(space, info, askedBy(info, values)))
    const part = (shared: boolean) =>
      Object.fromEntries(said.filter(([name]) => isShared(name) === shared))
    return (await answer(info, part(true))) && (await keep(part(false)))
  }
}
