import type { SetupProps } from "../contracts/ui/index.ts"
import { CALLBACK } from "../plugin/index.ts"
import { ConnectionSetup } from "./ConnectionSetup.tsx"
import { type Connector, type ConnectorLook, connectorAtoms } from "./connector.ts"
import { defineWebPlugin, type WebPlugin } from "./defineWebPlugin.ts"
import { SdkMessages } from "./messages.ts"
import { SignInCallback } from "./SignInCallback.tsx"

/** The web side of a connector: how it is connected, the same for every service. */
export const defineWebConnector = (
  connector: Connector,
  { catalogs, ...look }: ConnectorLook,
): WebPlugin => {
  const shared = { connector, atoms: connectorAtoms(connector) }
  return defineWebPlugin(connector, {
    catalogs,
    icon: look.icon,
    pages: [
      {
        path: CALLBACK,
        component: () => <SignInCallback {...shared} />,
        title: SdkMessages.text("connection"),
      },
    ],
    setup: (props: SetupProps) => <ConnectionSetup {...shared} {...look} {...props} />,
  })
}
