import type { Failure } from "@daive/sdk/plugin"
import type { Send } from "@daive/sdk/server"
import { Effect, identity, Option, Schema } from "effect"
import { HttpClientRequest } from "effect/http"
import { GITHUB } from "../shared/plugin.ts"

/** Where GitHub answers. The server of a company has its API under its own address. */
export const addressesOf = (url: string) => {
  if (url !== GITHUB && !url.endsWith(".ghe.com")) {
    return { graphql: `${url}/api/graphql`, rest: `${url}/api/v3` }
  }
  const api = url.replace("://", "://api.")
  return { graphql: `${api}/graphql`, rest: api }
}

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
  if (status === 401) return "GitHub refused the sign-in: connect it again in Settings."
  if (status === 429 || error?.type === "RATE_LIMITED" || /rate limit/i.test(words ?? "")) {
    return "GitHub was asked too much: it answers again within the hour."
  }
  if (error?.type === "NOT_FOUND" || /not accessible by/i.test(words ?? "")) {
    return `GitHub does not let Daive do that: install its app on the repository, or give it the permission it lacks (Actions, for the checks). It said: ${words}`
  }
  return error !== undefined || status >= 400 ? words : null
}

/** Asks GitHub with a token: its GraphQL API, and its REST API for what the first does not have. */
export const makeApi = <E>(
  send: Send,
  url: Effect.Effect<string>,
  token: Effect.Effect<string, E>,
) => {
  const addresses = Effect.map(url, addressesOf)
  const signed = Effect.fnUntraced(function* <A, I>(
    request: HttpClientRequest.HttpClientRequest,
    schema: Schema.Codec<A, I>,
    as?: "text",
  ) {
    return yield* send(
      request.pipe(
        HttpClientRequest.bearerToken(yield* token),
        // GitHub refuses a request that does not name its client.
        HttpClientRequest.setHeader("user-agent", "daive"),
      ),
      schema,
      as,
    )
  })
  const rest = <A, I>(
    method: "GET" | "POST",
    path: string,
    schema: Schema.Codec<A, I>,
    { as, body }: { readonly as?: "text"; readonly body?: object } = {},
  ) =>
    Effect.flatMap(addresses, ({ rest: url }) =>
      signed(
        HttpClientRequest.make(method)(`${url}${path}`).pipe(
          HttpClientRequest.setHeader("accept", "application/vnd.github+json"),
          body === undefined ? identity : HttpClientRequest.bodyJsonUnsafe(body),
        ),
        schema,
        as,
      ),
    )
  return {
    graphql: <A, I>(
      operation: string,
      query: string,
      variables: object,
      schema: Schema.Codec<A, I>,
    ) =>
      addresses.pipe(
        Effect.flatMap(({ graphql }) =>
          signed(
            HttpClientRequest.post(graphql).pipe(
              HttpClientRequest.bodyJsonUnsafe({ operationName: operation, query, variables }),
            ),
            Schema.Struct({ data: schema }),
          ),
        ),
        Effect.map(({ data }) => data),
      ),
    get: <A, I>(path: string, schema: Schema.Codec<A, I>) => rest("GET", path, schema),
    /** What is not JSON: a log. */
    text: (path: string) => rest("GET", path, Schema.String, { as: "text" }),
    post: (path: string, body?: object) =>
      rest("POST", path, Schema.Unknown, body === undefined ? {} : { body }),
  }
}

export type Api = ReturnType<typeof makeApi<Failure>>
