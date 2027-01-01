import type { SetupProps } from "../contracts/ui/index.ts"
import { CALLBACK } from "../plugin/index.ts"
import { ConnectionSetup } from "./ConnectionSetup.tsx"
import { type Connector, type ConnectorLook, connectorAtoms } from "./connector.ts"
import { type Drawn, defineWebPlugin, type WebPlugin } from "./defineWebPlugin.ts"
import { SdkMessages } from "./messages.ts"
import { SignInCallback } from "./SignInCallback.tsx"

/** The web side of a connector: how it is connected, the same for every service. */
export const defineWebConnector = <C extends Connector>(
  connector: C,
  { catalogs, templates, ...look }: ConnectorLook & Drawn<C>,
): WebPlugin => {
  const shared = { connector, atoms: connectorAtoms(connector) }
  return defineWebPlugin<Connector>(connector, {
    catalogs,
    icon: look.icon,
    ...(templates === undefined ? {} : { templates }),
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
