import { navigate, pluginClient, useLoadable, workspacesAtom } from "@daive/sdk/web"
import { Effect, Stream } from "effect"
import { Atom } from "effect/reactivity"
import { type Session, sessions } from "../../shared/sessions.ts"
import { again } from "../client.ts"
import { followed, NOTHING_YET } from "./thread.ts"

export const client = pluginClient(sessions, { live: true })

export const sessionsAtom = client.query("ListSessions", undefined)

/** The sessions with a tile and a place in the bar: Dave has his own. */
export const openOf = (all: ReadonlyArray<Session>) =>
  all.filter(({ open, origin }) => open && origin === "me")

/** All but the orchestrators, which have a page of their own, and Dave while nothing was said. */
export const shownOf = (all: ReadonlyArray<Session>) =>
  all.filter(({ origin, begun }) => origin === "me" || (origin === "dave" && begun))

/** The conversations with Dave I talked in from this tab: he shows a page here, not in the others. */
const mine = new Set<string>()
export const followDave = (id: string) => void mine.add(id)

/** A session and all that is said in it, as it is said. */
export const threadAtom = Atom.family((id: string) =>
  client.runtime.atom(
    Stream.unwrap(client.service.use((ask) => Effect.succeed(ask("WatchSession", { id })))).pipe(
      Stream.retry(again),
      Stream.tap((news) =>
        Effect.sync(() => {
          if (news.type === "show" && mine.has(id)) navigate(news.href)
        }),
      ),
      Stream.scan(() => NOTHING_YET, followed),
    ),
  ),
)

/** What a message may start with. It wakes the session up: asked once a `/` is typed. */
export const commandsAtom = Atom.family((id: string) =>
  client.query("ListCommands", { id }, { reactivityKeys: [] }),
)

/** What is typed in a session and not sent yet, wherever it is shown. */
export const draftAtom = Atom.family((_id: string) => Atom.keepAlive(Atom.make("")))

/** The conversation with Dave: as I left it, or another once that one is closed. */
export const daveAtom = client.query("OpenDave", { fresh: false })

/** Where a session works, in a few words. */
export const usePlaceOf = () => {
  const { value } = useLoadable(workspacesAtom)
  return ({ workspace, branch }: Pick<Session, "workspace" | "branch">) =>
    [value?.workspaces.find(({ id }) => id === workspace)?.name ?? workspace, branch]
      .filter(Boolean)
      .join(" · ") || undefined
}
