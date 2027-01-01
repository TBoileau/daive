import { Launcher, type LaunchRequest } from "@daive/sdk/web"
import { Button, type ButtonProps } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { MessageSquarePlus } from "lucide-react"
import { useState } from "react"
import { SessionsMessages } from "../../shared/sessionsMessages.ts"

/** Starts a session: in a workspace at once, or where I say. */
export const NewSession = ({
  workspace,
  ...look
}: Pick<ButtonProps, "variant" | "size"> & { readonly workspace?: string }) => {
  const t = useT(SessionsMessages)
  const [request, setRequest] = useState<LaunchRequest | null>(null)
  return (
    <>
      <Button
        {...look}
        icon={MessageSquarePlus}
        pending={request !== null}
        onClick={() =>
          setRequest({
            ...{ target: { type: "session" }, name: t("aSession"), inputs: [], item: null },
            ...(workspace === undefined ? { ask: true } : { workspace }),
          })
        }
      >
        {t("newSession")}
      </Button>
      <Launcher request={request} onClose={() => setRequest(null)} />
    </>
  )
}
