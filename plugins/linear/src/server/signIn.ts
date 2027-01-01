import { createHash, randomBytes } from "node:crypto"
import { Failure } from "@daive/sdk/plugin"
import type { Grant, Renewed } from "@daive/sdk/server"
import { Clock, Effect, Schema } from "effect"
import { HttpClientRequest } from "effect/http"
import { CALLBACK_PATH } from "../shared/plugin.ts"
import { type Authorization, type addressesOf, makeAsk, type Send } from "./api.ts"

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

const random = () => randomBytes(32).toString("base64url")

/**
 * Signing in with an OAuth app of Linear, by PKCE: the app has no secret, so its id can be in a
 * public repository. Linear sends the person back to a page of Daive.
 */
export const makeSignIn = ({
  send,
  addresses,
  clientId,
}: {
  readonly send: Send
  readonly addresses: ReturnType<typeof addressesOf>
  readonly clientId: string | undefined
}) => {
  /** The one that started last: what Linear sends back must be its own. */
  let started: { readonly state: string; readonly verifier: string; readonly back: string } | null =
    null

  const appId =
    clientId === undefined
      ? Effect.fail(Failure.of("Signing in needs the id of an app in daive.config.ts."))
      : Effect.succeed(clientId)

  const askToken = Effect.fnUntraced(function* (params: Readonly<Record<string, string>>) {
    const client_id = yield* appId
    const answer = yield* send(
      HttpClientRequest.post(addresses.token).pipe(
        HttpClientRequest.bodyUrlParams({ ...params, client_id }),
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
      addresses.graphql,
      Effect.succeed(authorization),
    )("Viewer", "query Viewer { viewer { id displayName } organization { name } }", {}, Viewer)
    return { id: viewer.id, name: viewer.displayName, space: organization.name }
  })

  return {
    start: Effect.fn("linear.startSignIn")(function* (port: number) {
      const client_id = yield* appId
      const verifier = random()
      started = { state: random(), verifier, back: `http://127.0.0.1:${port}${CALLBACK_PATH}` }
      const params = new URLSearchParams({
        client_id,
        response_type: "code",
        redirect_uri: started.back,
        scope: "read,write",
        state: started.state,
        code_challenge: createHash("sha256").update(verifier).digest("base64url"),
        code_challenge_method: "S256",
      })
      return `${addresses.authorize}?${params}`
    }),
    finish: Effect.fn("linear.finishSignIn")(function* (code: string, state: string) {
      const asked = started
      if (asked === null || asked.state !== state) {
        return yield* Failure.of("This sign-in was not started here: start it again.")
      }
      started = null
      const token = yield* askToken({
        grant_type: "authorization_code",
        code,
        redirect_uri: asked.back,
        code_verifier: asked.verifier,
      })
      const account = yield* accountOf({ kind: "oauth", token: token.token })
      return { kind: "oauth", account, ...token } satisfies Grant
    }),
    withToken: Effect.fn("linear.withToken")(function* (token: string) {
      const account = yield* accountOf({ kind: "token", token })
      return { kind: "token", account, token, refresh: null, expiresAt: null } satisfies Grant
    }),
    renew: (refresh: string): Effect.Effect<Renewed, Failure> =>
      askToken({ grant_type: "refresh_token", refresh_token: refresh }),
  }
}
