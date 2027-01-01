import type { IncomingMessage, ServerResponse } from "node:http"
import { Readable } from "node:stream"
import { pipeline } from "node:stream/promises"
import type { ReadableStream as NodeStream } from "node:stream/web"
import type { PluginApp } from "@daive/sdk/server"
import { HttpEffect } from "effect/http"

export type NodeHandler = (request: IncomingMessage, response: ServerResponse) => void

/**
 * Answers the requests of a Node server with an app of Effect. Through the web's `Request` and
 * `Response`: what `@effect/platform-node` writes itself is refused by Node before 22.19, which
 * 23.x is.
 */
export const webHandler = (app: PluginApp): NodeHandler => {
  const answer = HttpEffect.toWebHandler(app)
  return async (request, response) => {
    // The page left: what it asked for stops with it.
    const left = new AbortController()
    response.once("close", () => left.abort())
    try {
      const hasBody = request.method !== "GET" && request.method !== "HEAD"
      const answered = await answer(
        new Request(new URL(request.url ?? "/", `http://${request.headers.host}`), {
          method: request.method ?? "GET",
          headers: Object.entries(request.headersDistinct).flatMap(([name, values = []]) =>
            values.map((value): [string, string] => [name, value]),
          ),
          signal: left.signal,
          ...(hasBody ? { body: Readable.toWeb(request) as ReadableStream, duplex: "half" } : {}),
        }),
      )
      response.writeHead(answered.status, Object.fromEntries(answered.headers))
      if (answered.body === null) response.end()
      else await pipeline(Readable.fromWeb(answered.body as NodeStream), response)
    } catch (error) {
      if (left.signal.aborted) return
      console.error(error)
      if (response.headersSent) response.destroy()
      else response.writeHead(500).end()
    }
  }
}
