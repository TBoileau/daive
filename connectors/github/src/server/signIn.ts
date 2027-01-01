import { Failure } from "@daive/sdk/plugin"
import { type Grant, makePageSignIn, type Renewed, type Send } from "@daive/sdk/server"
import { Clock, Duration, Effect, Redacted, Schema } from "effect"
import { HttpClientRequest } from "effect/http"
import { github } from "../shared/plugin.ts"
import { makeApi } from "./api.ts"

const DeviceCode = Schema.Struct({
  device_code: Schema.String,
  user_code: Schema.String,
  verification_uri: Schema.String,
  /** In seconds, like `interval`: how long to wait between two questions. */
  expires_in: Schema.Number,
  interval: Schema.Number,
})
export type DeviceCode = typeof DeviceCode.Type

const Token = Schema.Struct({
  access_token: Schema.String,
  refresh_token: Schema.optionalKey(Schema.String),
  expires_in: Schema.optionalKey(Schema.Number),
})
/** Why there is no token yet, or never will be. GitHub says it with a 200. */
const NoToken = Schema.Struct({
  error: Schema.String,
  error_description: Schema.optionalKey(Schema.String),
  interval: Schema.optionalKey(Schema.Number),
})

/** The app to sign in with, as the settings say when it is asked for. */
export interface App {
  readonly clientId: string
  readonly clientSecret: Redacted.Redacted<string> | null
  readonly url: string
}

/** Asks for a token that ends and can be renewed, even of an app set otherwise. */
const SCOPE = "offline_access"

/**
 * Signing in with a GitHub App: on a page of GitHub, which sends the person back, when its secret is
 * known; else by the device flow, where the person types a code there.
 */
export const makeSignIn = ({
  send,
  app: chosen,
}: {
  readonly send: Send
  readonly app: Effect.Effect<App>
}) => {
  const page = makePageSignIn(github.id)
  const app = Effect.flatMap(chosen, (one) =>
    one.clientId === ""
      ? Effect.fail(Failure.of("Signing in needs the client ID of an app: give it in Settings."))
      : Effect.succeed(one),
  )
  const ask = Effect.fnUntraced(function* <A, I>(
    path: string,
    params: Readonly<Record<string, string>>,
    schema: Schema.Codec<A, I>,
  ) {
    const { clientId, clientSecret, url } = yield* app
    return yield* send(
      HttpClientRequest.post(`${url}${path}`).pipe(
        HttpClientRequest.acceptJson,
        HttpClientRequest.bodyUrlParams({
          ...params,
          client_id: clientId,
          ...(clientSecret === null ? {} : { client_secret: Redacted.value(clientSecret) }),
        }),
      ),
      schema,
    )
  })
  const askToken = (params: Readonly<Record<string, string>>) =>
    ask("/login/oauth/access_token", params, Schema.Union([Token, NoToken]))

  const renewedBy = Effect.fnUntraced(function* (token: typeof Token.Type) {
    const now = yield* Clock.currentTimeMillis
    return {
      token: token.access_token,
      refresh: token.refresh_token ?? null,
      expiresAt: token.expires_in === undefined ? null : now + token.expires_in * 1000,
    } satisfies Renewed
  })

  const accountOf = Effect.fnUntraced(function* (token: string) {
    const { viewer } = yield* makeApi(
      send,
      Effect.map(chosen, ({ url }) => url),
      Effect.succeed(token),
    ).graphql(
      "Viewer",
      "query Viewer { viewer { id login } }",
      {},
      Schema.Struct({ viewer: Schema.Struct({ id: Schema.String, login: Schema.String }) }),
    )
    return { id: viewer.id, name: viewer.login, space: null }
  })

  const grantOf = Effect.fnUntraced(function* (token: typeof Token.Type) {
    const account = yield* accountOf(token.access_token)
    const { url: from } = yield* chosen
    return { kind: "oauth", from, account, ...(yield* renewedBy(token)) } satisfies Grant
  })
  const refusedBy = ({ error, error_description }: typeof NoToken.Type) =>
    Failure.of(error_description ?? `GitHub said ${error}.`)

  return {
    /** The page of GitHub to sign in on; `null` when only a code will do. */
    startPage: Effect.fn("github.startPage")(function* (port: number) {
      const { clientId, clientSecret, url } = yield* app
      if (clientSecret === null) return null
      const params = { client_id: clientId, scope: SCOPE }
      return yield* page.start(`${url}/login/oauth/authorize`, port, params)
    }),
    finishPage: Effect.fn("github.finishPage")(function* (code: string, state: string) {
      const answer = yield* askToken(yield* page.finish(code, state))
      return yield* "access_token" in answer ? grantOf(answer) : refusedBy(answer)
    }),
    startCode: ask("/login/device/code", { scope: SCOPE }, DeviceCode),
    /** Waits until the person typed the code, refused, or let it end. */
    finishCode: Effect.fn("github.finishCode")(function* ({ device_code, interval }: DeviceCode) {
      let wait = interval
      while (true) {
        yield* Effect.sleep(Duration.seconds(wait))
        const answer = yield* askToken({
          device_code,
          grant_type: "urn:ietf:params:oauth:grant-type:device_code",
        })
        if ("access_token" in answer) return yield* grantOf(answer)
        if (answer.error === "slow_down") wait = answer.interval ?? wait + 5
        else if (answer.error !== "authorization_pending") return yield* refusedBy(answer)
      }
    }),
    withToken: Effect.fn("github.withToken")(function* (token: string) {
      const account = yield* accountOf(token)
      const { url: from } = yield* chosen
      return { kind: "token", from, account, token, refresh: null, expiresAt: null } satisfies Grant
    }),
    renew: Effect.fn("github.renew")(function* (refresh: string) {
      const answer = yield* askToken({ grant_type: "refresh_token", refresh_token: refresh })
      if ("access_token" in answer) return yield* renewedBy(answer)
      return yield* Failure.of("The sign-in to GitHub ended: connect it again in Settings.")
    }),
  }
}
