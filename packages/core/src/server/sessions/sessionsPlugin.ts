import { defineServerPlugin } from "@daive/sdk/server"
import { sessions } from "../../shared/sessions.ts"
import type { Sessions } from "./makeSessions.ts"

/** What answers the pages of the sessions, the bar on the right and Dave. */
export const sessionsPlugin = (all: Sessions) =>
  defineServerPlugin(sessions, () =>
    sessions.rpcs.toLayer({
      ListSessions: () => all.all,
      WatchSession: ({ id }) => all.watch(id),
      SendMessage: ({ id, ...said }) => all.send(id, said),
      InterruptSession: ({ id }) => all.interrupt(id),
      AnswerSession: ({ id, request, answer }) => all.answer(id, request, answer),
      RenameSession: ({ id, title }) => all.rename(id, title),
      SetSessionModel: ({ id, model }) => all.setModel(id, model),
      SetSessionMode: ({ id, mode }) => all.setMode(id, mode),
      OpenSession: ({ id }) => all.open(id),
      CloseSession: ({ id }) => all.close(id),
      RemoveSession: ({ id }) => all.remove(id),
      OrderSessions: ({ ids }) => all.order(ids),
      ListCommands: ({ id }) => all.commands(id),
      ListPaths: ({ id, typed }) => all.paths(id, typed),
      OpenDave: ({ fresh }) => all.dave(fresh),
    }),
  )
