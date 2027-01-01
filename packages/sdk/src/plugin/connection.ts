import { Schema } from "effect"

/** Who a connector acts as, as the service names them. */
export const Account = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  /** The workspace or the organization, when the service has one. */
  space: Schema.NullOr(Schema.String),
})
export type Account = typeof Account.Type

/** How a connector stands, for its page. The token itself never leaves the server side. */
export const ConnectionStatus = Schema.Struct({
  account: Schema.NullOr(Account),
  /** Whether signing in on the service is possible: it takes an app there. */
  canSignIn: Schema.Boolean,
})
export type ConnectionStatus = typeof ConnectionStatus.Type
