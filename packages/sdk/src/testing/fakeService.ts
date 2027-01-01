import { createServer } from "node:http"
import type { AddressInfo } from "node:net"
import { Effect } from "effect"

/** A request a simulated service received. */
export interface FakeRequest {
  readonly method: string
  readonly url: URL
  readonly headers: Readonly<Record<string, string | ReadonlyArray<string> | undefined>>
  readonly body: string
}

/** What it answers: an object is sent as JSON. */
export interface FakeAnswer {
  readonly status?: number
  readonly headers?: Readonly<Record<string, string>>
  readonly body?: unknown
}

/**
 * A service simulated on this computer, for as long as the scope is open: a connector is tried
 * against real HTTP, and nobody's account is touched. `port` 0 takes a free one.
 */
export const fakeService = Effect.fn("fakeService")(function* (
  answer: (request: FakeRequest) => FakeAnswer,
  port = 0,
) {
  const server = yield* Effect.acquireRelease(
    Effect.callback<ReturnType<typeof createServer>>((resume) => {
      const listening = createServer(async (request, response) => {
        const chunks: Array<Buffer> = []
        for await (const chunk of request) chunks.push(chunk)
        const {
          status = 200,
          headers = {},
          body = "",
        } = answer({
          method: request.method ?? "GET",
          url: new URL(request.url ?? "/", `http://${request.headers.host}`),
          headers: request.headers,
          body: Buffer.concat(chunks).toString(),
        })
        const json = typeof body !== "string"
        response.writeHead(status, {
          "content-type": json ? "application/json" : "text/html; charset=utf-8",
          ...headers,
        })
        response.end(json ? JSON.stringify(body) : body)
      })
      listening.listen(port, "127.0.0.1", () => resume(Effect.succeed(listening)))
    }),
    (listening) =>
      Effect.callback<void>((resume) => {
        listening.close(() => resume(Effect.void))
        listening.closeAllConnections()
      }),
  )
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})
