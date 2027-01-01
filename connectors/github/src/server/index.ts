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
  servePeople,
} from "@daive/sdk/server"
import { Cause, Effect, FiberHandle, type Scope, Stream } from "effect"
import { GitHubMessages } from "../shared/messages.ts"
import { github } from "../shared/plugin.ts"
import { makeApi, problemIn } from "./api.ts"
import { makeIssueSource } from "./issueSource.ts"
import { peopleOf } from "./people.ts"
import { makePullRequestSource } from "./pullRequestSource.ts"
import { followed } from "./repositories.ts"
import { makeSignIn } from "./signIn.ts"

/** Connects to GitHub, and brings its pull requests and its issues for as long as it is connected. */
export const answers = () =>
  github.rpcs.toLayer(
    Effect.gen(function* () {
      const contracts = yield* Contracts
      const changes = yield* Changes
      const { projectFolder } = yield* PluginContext
      const settings = (yield* Settings).of(github)
      const send = yield* makeSend({ service: "GitHub", problemIn })
      const signIn = makeSignIn({ send, app: settings.get })

      /** Runs `bring` for as long as I want what `what` names. */
      const whileOn = (what: "pulls" | "issues", bring: Effect.Effect<void, never, Scope.Scope>) =>
        settings.changes.pipe(
          Stream.map((chosen) => chosen[what]),
          Stream.changes,
          Stream.switchMap((on) =>
            on
              ? bring.pipe(Effect.andThen(Effect.never), Stream.fromEffect, Stream.scoped)
              : Stream.empty,
          ),
          Stream.runDrain,
          Effect.forkScoped,
        )

      const connection = yield* makeConnection({
        address: Effect.map(settings.get, ({ url }) => url),
        renew: signIn.renew,
        whileConnected: Effect.fnUntraced(function* ({ grant }, account) {
          const shared = {
            api: makeApi(
              send,
              Effect.map(settings.get, ({ url }) => url),
              Effect.map(grant, ({ token }) => token),
            ),
            settings: settings.get,
            repositories: Effect.flatMap(settings.get, (chosen) => followed(chosen, projectFolder)),
            changes: Stream.drop(settings.changes, 1),
          }
          const pulls = makePullRequestSource({ ...shared, me: account.name })
          const issues = makeIssueSource({ ...shared, account })
          yield* whileOn("pulls", contracts.provide(PullRequestSources, pulls))
          yield* whileOn("issues", contracts.provide(IssueSources, issues))
          yield* servePeople({
            ...{ prefix: "github-user", name: GitHubMessages.text("user"), icon: "user" },
            all: peopleOf(shared),
          })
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
          Effect.map(Effect.all([connection.account, settings.get]), ([account, { clientId }]) => ({
            account,
            canSignIn: clientId !== "",
            waiting,
            problem,
          })),
        StartSignIn: Effect.fnUntraced(function* ({ port }) {
          const page = yield* signIn.startPage(port)
          if (page !== null) return page
          const code = yield* signIn.startCode
          yield* set({ code: code.user_code, url: code.verification_uri }, null)
          yield* signIn.finishCode(code).pipe(
            Effect.flatMap(connect),
            Effect.catchCause((cause) =>
              Cause.hasInterruptsOnly(cause) ? Effect.void : set(null, Failure.reasonOf(cause)),
            ),
            FiberHandle.run(signingIn),
          )
          return null
        }),
        FinishSignIn: ({ code, state }) =>
          Effect.flatMap(signIn.finishPage(code, state), connect).pipe(
            Effect.andThen(FiberHandle.clear(signingIn)),
          ),
        ConnectWithToken: ({ token }) =>
          Effect.flatMap(signIn.withToken(token), connect).pipe(
            Effect.andThen(FiberHandle.clear(signingIn)),
          ),
        Disconnect: () => connection.disconnect,
      }
    }),
  )

export default defineServerPlugin(github, answers)
