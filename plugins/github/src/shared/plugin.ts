import { Text } from "@daive/sdk/i18n"
import { ConnectionStatus, definePlugin, Failure } from "@daive/sdk/plugin"
import { Schema } from "effect"
import { Rpc, RpcGroup } from "effect/rpc"
import { GitHubMessages } from "./messages.ts"

export const github = definePlugin("github", {
  name: GitHubMessages.text("github"),
  description: GitHubMessages.text("description"),
  options: Schema.Struct({
    /** The client id of the GitHub App to sign in with; it is not a secret. */
    clientId: Schema.optionalKey(Schema.String),
    /** Another address than GitHub's: a simulated one. */
    url: Schema.optionalKey(Schema.String),
  }),
  settings: {
    repositories: {
      kind: "text",
      label: GitHubMessages.text("repositories"),
      help: GitHubMessages.text("repositoriesHint"),
      initial: "",
    },
  },
  rpcs: RpcGroup.make(
    Rpc.make("ReadConnection", {
      success: Schema.Struct({
        ...ConnectionStatus.fields,
        /** A sign-in that waits for me on GitHub, with this code. */
        waiting: Schema.NullOr(Schema.Struct({ code: Schema.String, url: Schema.String })),
        /** Why the last one did not go through. */
        problem: Schema.NullOr(Text),
      }),
    }),
    Rpc.make("StartSignIn", { error: Failure }),
    Rpc.make("ConnectWithToken", { payload: { token: Schema.NonEmptyString }, error: Failure }),
    Rpc.make("Disconnect", { error: Failure }),
  ),
})
