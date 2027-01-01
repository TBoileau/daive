import { IssueSources } from "@daive/plugin-issues/contract"
import { Contracts, defineServerPlugin, makeConnection, Settings } from "@daive/sdk/server"
import { Effect, Stream } from "effect"
import { HttpClient } from "effect/http"
import { linear } from "../shared/plugin.ts"
import { addressesOf, makeAsk, makeSend } from "./api.ts"
import { makeIssueSource } from "./issueSource.ts"
import { makeSignIn } from "./signIn.ts"

/** Connects to Linear, and brings its issues for as long as it is connected. */
export const answers = ({ clientId, url }: (typeof linear.options)["Type"]) =>
  linear.rpcs.toLayer(
    Effect.gen(function* () {
      const contracts = yield* Contracts
      const settings = (yield* Settings).of(linear)
      const addresses = addressesOf(url)
      const send = makeSend(yield* HttpClient.HttpClient)
      const signIn = makeSignIn({ send, addresses, clientId })

      const connection = yield* makeConnection({
        renew: signIn.renew,
        whileConnected: ({ grant }, account) =>
          makeIssueSource({
            ask: makeAsk(send, addresses.graphql, grant),
            account,
            teams: Effect.map(settings.get, ({ teams }) => teams),
            changes: Stream.drop(settings.changes, 1),
          }).pipe(Effect.flatMap((source) => contracts.provide(IssueSources, source))),
      })

      return {
        ReadConnection: () =>
          Effect.map(connection.account, (account) => ({
            account,
            canSignIn: clientId !== undefined,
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
