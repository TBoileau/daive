import { Schema } from "effect"

/** Whether something is done without asking me, after my yes, or never. */
export const Permission = Schema.Literals(["allow", "ask", "deny"])
export type Permission = typeof Permission.Type
