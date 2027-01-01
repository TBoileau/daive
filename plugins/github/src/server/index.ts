import { IssueSources } from "@daive/plugin-issues/contract"
import { PullRequestSources } from "@daive/plugin-pull-requests/contract"
import type { Text } from "@daive/sdk/i18n"
import { Failure } from "@daive/sdk/plugin"
import {
  Changes,
  Contracts,
  defineServerPlugin,
  makeConnection,
  makeSend,
  PluginContext,
  Settings,
} from "@daive/sdk/server"
import { Cause, Effect, FiberHandle, Stream } from "effect"
import { github } from "../shared/plugin.ts"
import { addressesOf, makeApi, problemIn } from "./api.ts"
import { makeIssueSource } from "./issueSource.ts"
import { makePullRequestSource } from "./pullRequestSource.ts"
import { followed } from "./repositories.ts"
import { makeSignIn } from "./signIn.ts"

/** Connects to GitHub, and brings its pull requests and its issues for as long as it is connected. */
export const answers = ({ clientId, url }: (typeof github.options)["Type"]) =>
  github.rpcs.toLayer(
    Effect.gen(function* () {
      const contracts = yield* Contracts
      const changes = yield* Changes
      const { projectFolder } = yield* PluginContext
      const settings = (yield* Settings).of(github)
      const addresses = addressesOf(url)
      const send = yield* makeSend({ service: "GitHub", problemIn })
      const signIn = makeSignIn({ send, addresses, clientId })

      const connection = yield* makeConnection({
        renew: signIn.renew,
        whileConnected: Effect.fnUntraced(function* ({ grant }, account) {
          const shared = {
            api: makeApi(
              send,
              addresses.api,
              Effect.map(grant, ({ token }) => token),
            ),
            repositories: Effect.flatMap(settings.get, ({ repositories }) =>
              followed(repositories, projectFolder),
            ),
            changes: Stream.drop(settings.changes, 1),
          }
          yield* contracts.provide(
            PullRequestSources,
            makePullRequestSource({ ...shared, me: account.name }),
          )
          yield* contracts.provide(IssueSources, makeIssueSource({ ...shared, account }))
        }),
      })

      /** The sign-in that waits for the person: starting another one ends it. */
      const signingIn = yield* FiberHandle.make()
      let waiting: { readonly code: string; readonly url: string } | null = null
      let problem: Text | null = null
      const set = (now: typeof waiting, why: typeof problem) =>
        Effect.suspend(() => {
          waiting = now
          problem = why
          return changes.publish
        })
      const connect = (grant: Parameters<typeof connection.connect>[0]) =>
        connection.connect(grant).pipe(Effect.andThen(set(null, null)))

      return {
        ReadConnection: () =>
          Effect.map(connection.account, (account) => ({
            account,
            canSignIn: clientId !== undefined,
            waiting,
            problem,
          })),
        StartSignIn: Effect.fnUntraced(function* () {
          const code = yield* signIn.start
          yield* set({ code: code.user_code, url: code.verification_uri }, null)
          yield* signIn.finish(code).pipe(
            Effect.flatMap(connect),
            Effect.catchCause((cause) =>
              Cause.hasInterruptsOnly(cause) ? Effect.void : set(null, Failure.reasonOf(cause)),
            ),
            FiberHandle.run(signingIn),
          )
        }),
        ConnectWithToken: ({ token }) =>
          Effect.flatMap(signIn.withToken(token), connect).pipe(
            Effect.andThen(FiberHandle.clear(signingIn)),
          ),
        Disconnect: () => connection.disconnect,
      }
    }),
  )

export default defineServerPlugin(github, answers)
