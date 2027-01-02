import { defineServerPlugin } from "@daive/sdk/server"
import { Effect } from "effect"
import { spaces } from "../../shared/spaces.ts"
import type { Orchestrators } from "./makeOrchestrators.ts"
import type { Spaces } from "./makeSpaces.ts"

/** What answers the pages of the spaces, and Dave. */
export const spacesPlugin = (all: Spaces, orchestrators: Orchestrators) => {
  const edit = (id: string, change: Parameters<Spaces["edit"]>[1]) =>
    Effect.andThen(all.find(id), Effect.asVoid(all.edit(id, change)))
  return defineServerPlugin(spaces, () =>
    spaces.rpcs.toLayer({
      ListSpaces: () => orchestrators.list,
      ListSubjects: () => all.subjects,
      ListSpaceItems: ({ id }) =>
        Effect.flatMap(all.find(id), ({ value }) =>
          Effect.map(all.members.of(value), (items) => [...items.values()]),
        ),
      SaveSpace: ({ id, was, space }) => all.save(id, was, space),
      RemoveSpace: ({ id }) => orchestrators.remove(id),
      ArchiveSpace: ({ id }) => orchestrators.archive(id),
      ReopenSpace: ({ id }) => orchestrators.reopen(id),
      SavePage: ({ id, page, ...given }) => all.savePage(id, page, given),
      RemovePage: ({ id, page }) => all.removePage(id, page),
      PlaceOnPage: ({ id, page, template, inputs, at }) =>
        all.grid(id, page).place(template, inputs, at ?? null),
      ChangeOnPage: ({ id, page, placed, inputs }) => all.grid(id, page).setInputs(placed, inputs),
      ArrangePage: ({ id, page, places }) => all.grid(id, page).arrange(places),
      TakeOffPage: ({ id, page, placed }) => all.grid(id, page).takeOff(placed),
      PutBackOnPage: ({ id, page, placed }) => all.grid(id, page).putBack(placed),
      AnswerInput: ({ id, key, value }) => Effect.asVoid(all.answerInput(id, key, value)),
      ReadDesk: ({ id }) => orchestrators.desk(id),
      SetOrders: ({ id, orders }) => orchestrators.setOrders(id, orders),
      SetStandby: ({ id, on }) => (on ? orchestrators.pause(id, null) : orchestrators.resume(id)),
      TellOrchestrator: ({ id, text }) => orchestrators.say(id, text),
      MoveTracked: ({ id, places }) => orchestrators.moveTracked(id, places),
      SetTrackingLook: ({ id, look }) =>
        edit(id, ({ tracking, ...state }) => ({
          ...state,
          tracking: tracking === null ? null : { ...tracking, look },
        })),
      PinOnDesk: ({ id, placed, pinned }) =>
        edit(id, ({ templates, ...state }) => ({
          ...state,
          templates: templates.map((one) => (one.id === placed ? { ...one, pinned } : one)),
        })),
      TakeOffDesk: ({ id, placed }) =>
        edit(id, ({ templates, ...state }) => ({
          ...state,
          templates: templates.filter((one) => one.id !== placed),
        })),
      CorrectDecision: ({ id, decision, words }) => orchestrators.correct(id, decision, words),
      SeeDecisions: ({ id, decisions }) =>
        edit(id, ({ decisions: kept, ...state }) => ({
          ...state,
          decisions: kept.filter((one) => !decisions.includes(one.id)),
        })),
    }),
  )
}
