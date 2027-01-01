import { Context } from "effect"

/**
 * Who may make a request besides the page it was written for. Dave does in the interface all that
 * a person can: it reads freely, and asks before it changes something.
 * - `read`: it changes nothing
 * - `write`: it changes something
 * - `person`: a secret, a consent, an answer that is a person's to give. Dave never makes it, nor
 *   what says nothing of itself
 */
export type Access = "read" | "write" | "person"

/** What a request says of itself, in the annotations of its `Rpc`. */
export interface About {
  readonly access: Access
  /** For Claude: what it does and what it gives back. Its name says it without one. */
  readonly help: string | null
}

export const RequestAbout = Context.Reference<About>("@daive/sdk/RequestAbout", {
  defaultValue: () => ({ access: "person", help: null }),
})

interface Annotated<Self> {
  annotate(tag: typeof RequestAbout, value: About): Self
}

const says =
  (access: Access) =>
  (help?: string) =>
  <R extends Annotated<unknown>>(rpc: R) =>
    // An annotation leaves the type of a request as it was.
    rpc.annotate(RequestAbout, { access, help: help ?? null }) as R

/** `Rpc.make("ListIssues", …).pipe(reads("Every issue, as last read."))` */
export const reads = says("read")
export const writes = says("write")
export const personal = says("person")
