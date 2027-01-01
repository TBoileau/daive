import type { Failure } from "@daive/sdk/plugin"
import type { Send } from "@daive/sdk/server"
import { Effect, Option, Schema } from "effect"
import { HttpClientRequest } from "effect/http"
import { LINEAR } from "../shared/plugin.ts"

/** Where Linear answers. Another address than its own has it all in one place. */
export const addressesOf = (url: string) => {
  const api = url === LINEAR ? "https://api.linear.app" : url
  return {
    authorize: `${url}/oauth/authorize`,
    token: `${api}/oauth/token`,
    graphql: `${api}/graphql`,
  }
}

const Errors = Schema.Struct({
  errors: Schema.optionalKey(
    Schema.NonEmptyArray(
      Schema.Struct({
        message: Schema.String,
        extensions: Schema.optionalKey(
          Schema.Struct({
            code: Schema.optionalKey(Schema.String),
            userPresentableMessage: Schema.optionalKey(Schema.String),
          }),
        ),
      }),
    ),
  ),
})

/** What Linear says went wrong, for the person. It says so with any status. */
export const problemIn = (status: number, body: unknown): string | null => {
  const said = Option.getOrNull(Schema.decodeUnknownOption(Errors)(body))
  const error = said?.errors?.[0]
  const code = error?.extensions?.code
  if (status === 401 || code === "AUTHENTICATION_ERROR") {
    return "Linear refused the sign-in: connect it again in Settings."
  }
  if (status === 429 || code === "RATELIMITED") {
    return "Linear was asked too much: it answers again within the hour."
  }
  return error?.extensions?.userPresentableMessage ?? error?.message ?? null
}

/** What authorizes a request: an API key goes alone, a token of an app as a bearer. */
export interface Authorization {
  readonly kind: "token" | "oauth"
  readonly token: string
}

/** Asks Linear's GraphQL API. `operation` is the name `query` gives itself. */
export const makeAsk =
  <E>(send: Send, url: Effect.Effect<string>, authorization: Effect.Effect<Authorization, E>) =>
  <A, I>(operation: string, query: string, variables: object, schema: Schema.Codec<A, I>) =>
    Effect.gen(function* () {
      // Read first: the authorization is then refused if the address changes in between.
      const address = yield* url
      const { kind, token } = yield* authorization
      const { data } = yield* send(
        HttpClientRequest.post(address).pipe(
          HttpClientRequest.setHeader(
            "authorization",
            kind === "oauth" ? `Bearer ${token}` : token,
          ),
          HttpClientRequest.bodyJsonUnsafe({ operationName: operation, query, variables }),
        ),
        Schema.Struct({ data: schema }),
      )
      return data
    })

export type Ask = ReturnType<typeof makeAsk<Failure>>
