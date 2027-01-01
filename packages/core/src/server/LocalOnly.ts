import type { IncomingMessage } from "node:http"

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"])

/** Whether `address` is this computer, on `port`. */
const isOwn = (address: string, port: number): boolean => {
  const url = URL.parse(address)
  return (
    url !== null &&
    url.protocol === "http:" &&
    LOOPBACK.has(url.hostname) &&
    Number(url.port || 80) === port
  )
}

/**
 * Whether a request comes from the page Daive serves. Listening on 127.0.0.1 keeps the network
 * out, but not the other pages open in the browser:
 * - one whose domain was pointed at 127.0.0.1 is known by its `Host`;
 * - one of another site, or of another local server, by its `Origin`. A browser always gives one
 *   with what is not a plain read, so that is refused without it.
 */
export const isLocal = (
  request: Pick<IncomingMessage, "method" | "headers">,
  port: number,
): boolean => {
  const { host, origin, "sec-fetch-site": site } = request.headers
  if (host === undefined || !isOwn(`http://${host}`, port)) return false
  if (origin !== undefined) return isOwn(origin, port)
  return (
    request.method === "GET" && (site === undefined || ["same-origin", "none"].includes(`${site}`))
  )
}
