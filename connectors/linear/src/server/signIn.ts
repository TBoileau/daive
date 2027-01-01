import { Failure } from "@daive/sdk/plugin"
import { type Grant, makePageSignIn, type Renewed, type Send } from "@daive/sdk/server"
import { Clock, Effect, Redacted, Schema } from "effect"
import { HttpClientRequest } from "effect/http"
import { linear } from "../shared/plugin.ts"
import { type Authorization, addressesOf, makeAsk } from "./api.ts"

const Token = Schema.Struct({
  access_token: Schema.String,
  refresh_token: Schema.optionalKey(Schema.String),
  /** In seconds. */
  expires_in: Schema.Number,
})

const Viewer = Schema.Struct({
  viewer: Schema.Struct({ id: Schema.String, displayName: Schema.String }),
  organization: Schema.Struct({ name: Schema.String }),
})

/** The app to sign in with, as the settings say when it is asked for. */
export interface App {
  readonly clientId: string
  readonly clientSecret: Redacted.Redacted<string> | null
  readonly url: string
}

/**
 * Signing in with an OAuth app of Linear, by PKCE: a public app has no secret. Linear sends the
 * person back to a page of Daive.
 */
export const makeSignIn = ({
  send,
  app: chosen,
}: {
  readonly send: Send
  readonly app: Effect.Effect<App>
}) => {
  const page = makePageSignIn(linear.id)

  const app = Effect.flatMap(chosen, (one) =>
    one.clientId === ""
      ? Effect.fail(Failure.of("Signing in needs the client ID of an app: give it in Settings."))
      : Effect.succeed(one),
  )

  const askToken = Effect.fnUntraced(function* (params: Readonly<Record<string, string>>) {
    const { clientId, clientSecret, url } = yield* app
    const answer = yield* send(
      HttpClientRequest.post(addressesOf(url).token).pipe(
        HttpClientRequest.bodyUrlParams({
          ...params,
          client_id: clientId,
          ...(clientSecret === null ? {} : { client_secret: Redacted.value(clientSecret) }),
        }),
      ),
      Token,
    )
    const now = yield* Clock.currentTimeMillis
    return {
      token: answer.access_token,
      refresh: answer.refresh_token ?? null,
      expiresAt: now + answer.expires_in * 1000,
    }
  })

  /** Whom `authorization` acts for. */
  const accountOf = Effect.fnUntraced(function* (authorization: Authorization) {
    const { viewer, organization } = yield* makeAsk(
      send,
      Effect.map(chosen, ({ url }) => addressesOf(url).graphql),
      Effect.succeed(authorization),
    )("Viewer", "query Viewer { viewer { id displayName } organization { name } }", {}, Viewer)
    return { id: viewer.id, name: viewer.displayName, space: organization.name }
  })

  return {
    start: Effect.fn("linear.startSignIn")(function* (port: number) {
      const { clientId, url } = yield* app
      const params = { client_id: clientId, scope: "read,write" }
      return yield* page.start(addressesOf(url).authorize, port, params)
    }),
    finish: Effect.fn("linear.finishSignIn")(function* (code: string, state: string) {
      const token = yield* askToken(yield* page.finish(code, state))
      const account = yield* accountOf({ kind: "oauth", token: token.token })
      const { url: from } = yield* chosen
      return { kind: "oauth", from, account, ...token } satisfies Grant
    }),
    withToken: Effect.fn("linear.withToken")(function* (token: string) {
      const account = yield* accountOf({ kind: "token", token })
      const { url: from } = yield* chosen
      return { kind: "token", from, account, token, refresh: null, expiresAt: null } satisfies Grant
    }),
    renew: (refresh: string): Effect.Effect<Renewed, Failure> =>
      askToken({ grant_type: "refresh_token", refresh_token: refresh }),
  }
}
