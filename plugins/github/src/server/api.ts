import type { Failure } from "@daive/sdk/plugin"
import type { Send } from "@daive/sdk/server"
import { Effect, Option, Schema } from "effect"
import { HttpClientRequest } from "effect/http"

/** Where GitHub answers. `url` replaces all of it, for a simulated one. */
export const addressesOf = (url: string | undefined) => ({
  site: url ?? "https://github.com",
  api: url ?? "https://api.github.com",
})

const Problem = Schema.Struct({
  message: Schema.optionalKey(Schema.String),
  errors: Schema.optionalKey(
    Schema.Array(
      Schema.Struct({
        message: Schema.optionalKey(Schema.String),
        type: Schema.optionalKey(Schema.String),
      }),
    ),
  ),
})

/** What GitHub says went wrong, for the person: with a status, or in a GraphQL answer. */
export const problemIn = (status: number, body: unknown): string | null => {
  const said = Option.getOrNull(Schema.decodeUnknownOption(Problem)(body))
  const error = said?.errors?.[0]
  const words = error?.message ?? said?.message ?? null
  if (status === 401) return "GitHub refused the sign-in: connect it again on the Plugins page."
  if (status === 429 || error?.type === "RATE_LIMITED" || /rate limit/i.test(words ?? "")) {
    return "GitHub was asked too much: it answers again within the hour."
  }
  if (error?.type === "NOT_FOUND" || /not accessible by/i.test(words ?? "")) {
    return `GitHub does not let Daive in there: install its app on the repository. It said: ${words}`
  }
  return error !== undefined || status >= 400 ? words : null
}

/** Asks GitHub with a token: its GraphQL API, and its REST API for what the first does not have. */
export const makeApi = <E>(send: Send, api: string, token: Effect.Effect<string, E>) => {
  const signed = Effect.fnUntraced(function* <A, I>(
    request: HttpClientRequest.HttpClientRequest,
    schema: Schema.Codec<A, I>,
  ) {
    return yield* send(
      request.pipe(
        HttpClientRequest.bearerToken(yield* token),
        // GitHub refuses a request that does not name its client.
        HttpClientRequest.setHeader("user-agent", "daive"),
      ),
      schema,
    )
  })
  return {
    graphql: <A, I>(
      operation: string,
      query: string,
      variables: object,
      schema: Schema.Codec<A, I>,
    ) =>
      Effect.map(
        signed(
          HttpClientRequest.post(`${api}/graphql`).pipe(
            HttpClientRequest.bodyJsonUnsafe({ operationName: operation, query, variables }),
          ),
          Schema.Struct({ data: schema }),
        ),
        ({ data }) => data,
      ),
    get: <A, I>(path: string, schema: Schema.Codec<A, I>) =>
      signed(
        HttpClientRequest.get(`${api}${path}`).pipe(
          HttpClientRequest.setHeader("accept", "application/vnd.github+json"),
        ),
        schema,
      ),
  }
}

export type Api = ReturnType<typeof makeApi<Failure>>
