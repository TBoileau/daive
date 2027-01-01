import { Failure } from "@daive/sdk/plugin"
import type { Grant, Renewed, Send } from "@daive/sdk/server"
import { Clock, Duration, Effect, Schema } from "effect"
import { HttpClientRequest } from "effect/http"
import { type addressesOf, makeApi } from "./api.ts"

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

/**
 * Signing in with a GitHub App by the device flow: the person types a code on GitHub. The app gives
 * no secret, and GitHub has nothing to reach on this computer.
 */
export const makeSignIn = ({
  send,
  addresses: { site, api },
  clientId,
}: {
  readonly send: Send
  readonly addresses: ReturnType<typeof addressesOf>
  readonly clientId: string | undefined
}) => {
  const ask = Effect.fnUntraced(function* <A, I>(
    path: string,
    params: Readonly<Record<string, string>>,
    schema: Schema.Codec<A, I>,
  ) {
    if (clientId === undefined) {
      return yield* Failure.of("Signing in needs the id of an app in daive.config.ts.")
    }
    return yield* send(
      HttpClientRequest.post(`${site}${path}`).pipe(
        HttpClientRequest.acceptJson,
        HttpClientRequest.bodyUrlParams({ ...params, client_id: clientId }),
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
    const { viewer } = yield* makeApi(send, api, Effect.succeed(token)).graphql(
      "Viewer",
      "query Viewer { viewer { id login } }",
      {},
      Schema.Struct({ viewer: Schema.Struct({ id: Schema.String, login: Schema.String }) }),
    )
    return { id: viewer.id, name: viewer.login, space: null }
  })

  return {
    start: ask("/login/device/code", {}, DeviceCode),
    /** Waits until the person typed the code, refused, or let it end. */
    finish: Effect.fn("github.finishSignIn")(function* ({ device_code, interval }: DeviceCode) {
      let wait = interval
      while (true) {
        yield* Effect.sleep(Duration.seconds(wait))
        const answer = yield* askToken({
          device_code,
          grant_type: "urn:ietf:params:oauth:grant-type:device_code",
        })
        if ("access_token" in answer) {
          const account = yield* accountOf(answer.access_token)
          return { kind: "oauth", account, ...(yield* renewedBy(answer)) } satisfies Grant
        }
        if (answer.error === "slow_down") wait = answer.interval ?? wait + 5
        else if (answer.error !== "authorization_pending") {
          return yield* Failure.of(answer.error_description ?? `GitHub said ${answer.error}.`)
        }
      }
    }),
    withToken: Effect.fn("github.withToken")(function* (token: string) {
      const account = yield* accountOf(token)
      return { kind: "token", account, token, refresh: null, expiresAt: null } satisfies Grant
    }),
    renew: Effect.fn("github.renew")(function* (refresh: string) {
      const answer = yield* askToken({ grant_type: "refresh_token", refresh_token: refresh })
      if ("access_token" in answer) return yield* renewedBy(answer)
      return yield* Failure.of("The sign-in to GitHub ended: connect it again on the Plugins page.")
    }),
  }
}
