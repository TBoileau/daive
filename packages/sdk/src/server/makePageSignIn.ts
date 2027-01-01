import { createHash, randomBytes } from "node:crypto"
import { Effect } from "effect"
import { callbackOf, Failure } from "../plugin/index.ts"

const random = () => randomBytes(32).toString("base64url")

/**
 * Signing in on a page of a service, by OAuth with PKCE: it sends the person back to the connector
 * `id`. Only the one that started last can end.
 */
export const makePageSignIn = (id: string) => {
  let started: { readonly state: string; readonly verifier: string; readonly back: string } | null =
    null
  return {
    /** The page to sign in on. */
    start: (page: string, port: number, params: Readonly<Record<string, string>>) =>
      Effect.sync(() => {
        const verifier = random()
        started = { state: random(), verifier, back: callbackOf(id, port) }
        const query = new URLSearchParams({
          ...params,
          response_type: "code",
          redirect_uri: started.back,
          state: started.state,
          code_challenge: createHash("sha256").update(verifier).digest("base64url"),
          code_challenge_method: "S256",
        })
        return `${page}?${query}`
      }),
    /** What to ask the token with, once the person is back. */
    finish: (code: string, state: string) =>
      Effect.suspend(() => {
        const asked = started
        if (asked === null || asked.state !== state) {
          return Effect.fail(Failure.of("This sign-in was not started here: start it again."))
        }
        started = null
        return Effect.succeed({
          grant_type: "authorization_code",
          code,
          redirect_uri: asked.back,
          code_verifier: asked.verifier,
        })
      }),
  }
}
