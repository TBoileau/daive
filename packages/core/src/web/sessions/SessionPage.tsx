import type { PageProps } from "@daive/sdk/contracts/ui"
import { HomeButton, useLoadable } from "@daive/sdk/web"
import { Breadcrumb, Chip, StateMark, useDocumentTitle } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { Link2 } from "lucide-react"
import type { Session } from "../../shared/sessions.ts"
import { SessionsMessages } from "../../shared/sessionsMessages.ts"
import { threadAtom, usePlaceOf } from "./client.ts"
import { SessionConversation } from "./SessionConversation.tsx"
import { SessionMenu, useTitleOf } from "./SessionMenu.tsx"

/** A session over the whole page. */
export const SessionPage = ({ params }: PageProps) => {
  const id = params.id ?? ""
  const { value } = useLoadable(threadAtom(id))
  const session = value?.session ?? null
  return (
    <div className="flex h-full min-h-0 flex-col">
      {session === null ? null : <Head session={session} />}
      <div className="min-h-0 flex-1">
        <SessionConversation id={id} />
      </div>
    </div>
  )
}

const Head = ({ session }: { readonly session: Session }) => {
  const t = useT(SessionsMessages)
  const title = useTitleOf()(session)
  const place = usePlaceOf()(session)
  useDocumentTitle(title)
  return (
    <header className="flex min-h-14 shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-subtle px-4 py-2">
      <Breadcrumb steps={[{ label: t("sessions"), href: "/sessions" }]} />
      <h1 className="min-w-0 truncate text-heading text-primary">{title}</h1>
      <StateMark state={session.state} />
      <span className="ml-auto flex min-w-0 items-center gap-2">
        {session.item === null ? null : (
          <Chip icon={Link2} href={session.item.href} title={session.item.title}>
            {session.item.title}
          </Chip>
        )}
        {place === undefined ? null : (
          <span className="truncate text-small text-tertiary">{place}</span>
        )}
        <HomeButton prefix="session" id={session.id} size="sm" />
        <SessionMenu session={session} />
      </span>
    </header>
  )
}
