import { Schema } from "effect"
import { Rpc, RpcGroup } from "effect/rpc"
import { Text } from "../i18n/index.ts"
import { personal, reads } from "./access.ts"
import { Failure } from "./Failure.ts"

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
  /** A sign-in that waits for me on the service, with this code to type there. */
  waiting: Schema.NullOr(Schema.Struct({ code: Schema.String, url: Schema.String })),
  /** Why the last one did not go through. */
  problem: Schema.NullOr(Text),
})
export type ConnectionStatus = typeof ConnectionStatus.Type

/** What the page of a connector asks it, whatever the service. */
export const connectionRpcs = RpcGroup.make(
  Rpc.make("ReadConnection", { success: ConnectionStatus }).pipe(reads()),
  /** Gives the page of the service to sign in on; `null` when a code is to be typed there. */
  Rpc.make("StartSignIn", {
    /** The port Daive is open on, where the service sends me back. */
    payload: { port: Schema.Number },
    success: Schema.NullOr(Schema.String),
    error: Failure,
  }).pipe(personal()),
  /** With what the service put in the address it sent me back to. */
  Rpc.make("FinishSignIn", {
    payload: { code: Schema.String, state: Schema.String },
    error: Failure,
  }).pipe(personal()),
  Rpc.make("ConnectWithToken", {
    payload: { token: Schema.NonEmptyString },
    error: Failure,
  }).pipe(personal()),
  Rpc.make("Disconnect", { error: Failure }).pipe(personal()),
)

/** Where a service sends me back once I signed in there, under the address of its connector. */
export const CALLBACK = "/callback"

/** The same, whole: what the app on the service must be told. */
export const callbackOf = (connector: string, port: number) =>
  `http://127.0.0.1:${port}/${connector}${CALLBACK}`
