import { ConnectionStatus, definePlugin, Failure } from "@daive/sdk/plugin"
import { Schema } from "effect"
import { Rpc, RpcGroup } from "effect/rpc"
import { LinearMessages } from "./messages.ts"

/** Where Linear sends me back once I signed in there, on Daive itself. */
export const CALLBACK_PATH = "/linear/callback"

export const linear = definePlugin("linear", {
  name: LinearMessages.text("linear"),
  description: LinearMessages.text("description"),
  options: Schema.Struct({
    /** The id of the OAuth app to sign in with; it is not a secret. */
    clientId: Schema.optionalKey(Schema.String),
    /** Another address than Linear's: a simulated one. */
    url: Schema.optionalKey(Schema.String),
  }),
  settings: {
    teams: {
      kind: "text",
      label: LinearMessages.text("teams"),
      help: LinearMessages.text("teamsHint"),
      initial: "",
    },
  },
  rpcs: RpcGroup.make(
    Rpc.make("ReadConnection", { success: ConnectionStatus }),
    /** Gives the page of Linear where I sign in. */
    Rpc.make("StartSignIn", {
      payload: { port: Schema.Number },
      success: Schema.String,
      error: Failure,
    }),
    /** With what Linear put in the address it sent me back to. */
    Rpc.make("FinishSignIn", {
      payload: { code: Schema.String, state: Schema.String },
      error: Failure,
    }),
    Rpc.make("ConnectWithToken", { payload: { token: Schema.NonEmptyString }, error: Failure }),
    Rpc.make("Disconnect", { error: Failure }),
  ),
})
