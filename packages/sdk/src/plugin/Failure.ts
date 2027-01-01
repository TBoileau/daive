import { literal } from "@daive/ui/i18n"
import { Cause, Schema } from "effect"
import { Text } from "../i18n/index.ts"

/**
 * What went wrong, in words for a person: the one error that crosses the wire. Whatever else can
 * fail is turned into one where it is understood, with what to do about it.
 */
export class Failure extends Schema.TaggedError<Failure>()("Failure", { reason: Text }) {
  /** From words that are not in a catalog: what a service answered, a path. */
  static of(words: string): Failure {
    return new Failure({ reason: literal(words) })
  }

  /** Why something failed, whatever it failed with. */
  static reasonOf(cause: Cause.Cause<unknown>): Text {
    return Failure.from(Cause.squash(cause)).reason
  }

  /** From what was thrown. */
  static from(error: unknown): Failure {
    if (error instanceof Failure) return error
    if (error instanceof Error) return Failure.of(error.message)
    return Failure.of(
      typeof error === "object" && error !== null ? JSON.stringify(error) : String(error),
    )
  }

  override get message(): string {
    return "literal" in this.reason ? this.reason.literal : this.reason.key
  }
}
