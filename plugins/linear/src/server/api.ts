import { Failure } from "@daive/sdk/plugin"
import { Duration, Effect, Schema } from "effect"
import { type HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http"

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

/** What Linear says went wrong, for the person. It answers so with any status. */
const failureOf = ({ errors }: typeof Errors.Type, status: number) => {
  const error = errors?.[0]
  const code = error?.extensions?.code
  if (status === 401 || code === "AUTHENTICATION_ERROR") {
    return Failure.of("Linear refused the sign-in: connect it again on the Plugins page.")
  }
  if (status === 429 || code === "RATELIMITED") {
    return Failure.of("Linear was asked too much: it answers again within the hour.")
  }
  return Failure.of(
    error?.extensions?.userPresentableMessage ?? error?.message ?? `Linear answered ${status}.`,
  )
}

/** A request to Linear, its answer read with `schema`. What fails says why, never what was sent. */
export const makeSend = (http: HttpClient.HttpClient) =>
  Effect.fnUntraced(
    function* <A, I>(request: HttpClientRequest.HttpClientRequest, schema: Schema.Codec<A, I>) {
      const response = yield* http.execute(request)
      const said = yield* HttpClientResponse.schemaBodyJson(Errors)(response).pipe(
        Effect.orElseSucceed(() => ({})),
      )
      if (response.status >= 400 || "errors" in said) {
        return yield* failureOf(said, response.status)
      }
      return yield* HttpClientResponse.schemaBodyJson(schema)(response)
    },
    (sent) =>
      sent.pipe(
        Effect.scoped,
        Effect.timeoutOrElse({
          duration: Duration.seconds(20),
          orElse: () => Effect.fail(Failure.of("Linear did not answer within 20 seconds.")),
        }),
        Effect.catchTags({
          HttpClientError: () => Effect.fail(Failure.of("Linear cannot be reached.")),
          SchemaError: (error: Schema.SchemaError) =>
            Effect.logWarning("Linear's answer is not the one expected", error.message).pipe(
              Effect.andThen(Effect.fail(Failure.of("Linear gave an answer Daive cannot read."))),
            ),
        }),
      ),
  )

export type Send = ReturnType<typeof makeSend>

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
