import { Duration, Effect, Option, Schema } from "effect"
import { HttpClient, type HttpClientRequest } from "effect/http"
import { Failure } from "../plugin/index.ts"

const readJson = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Unknown))

/**
 * How a connector asks its service: an answer read with a schema, or a `Failure` a person
 * understands. It never repeats what was sent, which holds a token.
 */
export const makeSend = Effect.fn("makeSend")(function* (options: {
  /** As people call it: "Linear". */
  readonly service: string
  /**
   * What the service says went wrong in an answer, `null` when nothing did. Services say so with a
   * status, in the body of a 200, or both. `body` is what it sent, when that is JSON.
   */
  readonly problemIn: (status: number, body: unknown) => string | null
}) {
  const { service, problemIn } = options
  const http = yield* HttpClient.HttpClient
  return <A, I>(
    request: HttpClientRequest.HttpClientRequest,
    schema: Schema.Codec<A, I>,
    /** `text` for an answer that is not JSON: a log. */
    as: "json" | "text" = "json",
  ) =>
    Effect.gen(function* () {
      const response = yield* http.execute(request)
      const text = yield* response.text
      const body = Option.getOrNull(readJson(text))
      const problem = problemIn(response.status, body)
      if (problem !== null) return yield* Failure.of(problem)
      if (response.status >= 400)
        return yield* Failure.of(`${service} answered ${response.status}.`)
      return yield* Schema.decodeUnknownEffect(schema)(as === "text" ? text : body)
    }).pipe(
      Effect.timeoutOrElse({
        duration: Duration.seconds(20),
        orElse: () => Effect.fail(Failure.of(`${service} did not answer within 20 seconds.`)),
      }),
      Effect.catchTags({
        HttpClientError: () => Effect.fail(Failure.of(`${service} cannot be reached.`)),
        SchemaError: (error: Schema.SchemaError) =>
          Effect.logWarning(
            `What ${service} answered is not what was expected`,
            error.message,
          ).pipe(
            Effect.andThen(Effect.fail(Failure.of(`${service} gave an answer Daive cannot read.`))),
          ),
      }),
    )
})

/** Sends a request to a service, and reads its answer. */
export type Send = Effect.Success<ReturnType<typeof makeSend>>
