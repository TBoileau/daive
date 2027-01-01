import type { Failure } from "@daive/sdk/plugin"
import type { Send } from "@daive/sdk/server"
import { Effect, Option, Schema } from "effect"
import { HttpClientRequest } from "effect/http"

/** Where Linear answers. `url` replaces all of it, for a simulated one. */
export const addressesOf = (url: string | undefined) => ({
  authorize: `${url ?? "https://linear.app"}/oauth/authorize`,
  token: `${url ?? "https://api.linear.app"}/oauth/token`,
  graphql: `${url ?? "https://api.linear.app"}/graphql`,
})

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
    return "Linear refused the sign-in: connect it again on the Plugins page."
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
  <E>(send: Send, url: string, authorization: Effect.Effect<Authorization, E>) =>
  <A, I>(operation: string, query: string, variables: object, schema: Schema.Codec<A, I>) =>
    Effect.gen(function* () {
      const { kind, token } = yield* authorization
      const { data } = yield* send(
        HttpClientRequest.post(url).pipe(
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
