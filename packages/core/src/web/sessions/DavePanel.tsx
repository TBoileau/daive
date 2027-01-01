import { useLoadable, useRun } from "@daive/sdk/web"
import { AsyncContent, BrandMark, IconButton, ListSkeleton, Suggestions } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { MessageSquarePlus, X } from "lucide-react"
import { SessionsMessages } from "../../shared/sessionsMessages.ts"
import { client, daveAtom } from "./client.ts"
import { SessionConversation } from "./SessionConversation.tsx"

const IDEAS = ["ideaAgent", "ideaHook", "ideaView", "ideaExplain"] as const

/** Dave, beside the page: he does whatever I can do in Daive. */
export const DavePanel = ({ onClose }: { readonly onClose: () => void }) => {
  const t = useT(SessionsMessages)
  const { state, retry } = useLoadable(daveAtom)
  const { run: startAgain, pending } = useRun(client.mutation("OpenDave"))
  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex h-12 shrink-0 items-center gap-2 border-b border-subtle pr-2 pl-4">
        <BrandMark size="sm" />
        <h2 className="flex-1 text-heading text-primary">{t("dave")}</h2>
        <IconButton
          icon={MessageSquarePlus}
          size="sm"
          label={t("newConversation")}
          pending={pending}
          onClick={() => void startAgain({ payload: { fresh: true } })}
        />
        <IconButton icon={X} size="sm" label={t("closeDave")} onClick={onClose} />
      </header>
      <div className="min-h-0 flex-1">
        <AsyncContent
          state={state}
          skeleton={
            <div className="p-4">
              <ListSkeleton rows={3} />
            </div>
          }
          errorTitle={t("sessionUnreadable")}
          onRetry={retry}
        >
          {(id) => (
            <SessionConversation
              key={id}
              id={id}
              empty={(say) => (
                <div className="flex flex-col gap-4">
                  <p className="text-body-prose text-secondary">{t("daveIntro")}</p>
                  <Suggestions
                    items={IDEAS.map((key) => ({ key, label: t(key) }))}
                    onPick={({ label }) => say(label)}
                  />
                </div>
              )}
            />
          )}
        </AsyncContent>
      </div>
    </div>
  )
}
