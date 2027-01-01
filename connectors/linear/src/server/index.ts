import { IssueSources } from "@daive/plugin-issues/contract"
import {
  Contracts,
  defineServerPlugin,
  makeConnection,
  makeSend,
  Settings,
  servePeople,
} from "@daive/sdk/server"
import { Effect, Stream } from "effect"
import { LinearMessages } from "../shared/messages.ts"
import { linear } from "../shared/plugin.ts"
import { addressesOf, makeAsk, problemIn } from "./api.ts"
import { makeIssueSource, peopleOf } from "./issueSource.ts"
import { makeSignIn } from "./signIn.ts"

/** Connects to Linear, and brings its issues for as long as it is connected. */
export const answers = () =>
  linear.rpcs.toLayer(
    Effect.gen(function* () {
      const contracts = yield* Contracts
      const settings = (yield* Settings).of(linear)
      const send = yield* makeSend({ service: "Linear", problemIn })
      const signIn = makeSignIn({ send, app: settings.get })

      const connection = yield* makeConnection({
        address: Effect.map(settings.get, ({ url }) => url),
        renew: signIn.renew,
        whileConnected: Effect.fnUntraced(function* ({ grant }, account) {
          const ask = makeAsk(
            send,
            Effect.map(settings.get, ({ url }) => addressesOf(url).graphql),
            grant,
          )
          const source = yield* makeIssueSource({
            ...{ ask, account, settings: settings.get },
            changes: Stream.drop(settings.changes, 1),
          })
          yield* contracts.provide(IssueSources, source)
          yield* servePeople({
            ...{ prefix: "linear-user", name: LinearMessages.text("user"), icon: "user" },
            all: peopleOf(ask),
          })
        }),
      })

      return {
        ReadConnection: () =>
          Effect.map(Effect.all([connection.account, settings.get]), ([account, { clientId }]) => ({
            account,
            canSignIn: clientId !== "",
            waiting: null,
            problem: null,
          })),
        StartSignIn: ({ port }) => signIn.start(port),
        FinishSignIn: ({ code, state }) =>
          Effect.flatMap(signIn.finish(code, state), connection.connect),
        ConnectWithToken: ({ token }) =>
          Effect.flatMap(signIn.withToken(token), connection.connect),
        Disconnect: () => connection.disconnect,
      }
    }),
  )

export default defineServerPlugin(linear, answers)
