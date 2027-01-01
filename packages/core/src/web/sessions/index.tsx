import type { NavBadge } from "@daive/sdk/contracts/ui"
import { countBadge, defineWebPlugin } from "@daive/sdk/web"
import { asksMe } from "@daive/ui"
import { Atom } from "effect/reactivity"
import { LayoutGrid, MessagesSquare } from "lucide-react"
import { sessions } from "../../shared/sessions.ts"
import { SessionsMessages } from "../../shared/sessionsMessages.ts"
import { openOf, sessionsAtom, shownOf } from "./client.ts"
import { MultiplexPage } from "./MultiplexPage.tsx"
import { SessionPage } from "./SessionPage.tsx"
import { SessionsPage } from "./SessionsPage.tsx"
import { sessionsTemplates } from "./templates.tsx"

const words = SessionsMessages.text
const all = countBadge(sessionsAtom, (sessions) => shownOf(sessions).length)
const open = countBadge(sessionsAtom, (sessions) => openOf(sessions).length)
const waiting = countBadge(
  sessionsAtom,
  (sessions) => openOf(sessions).filter(({ state }) => asksMe(state)).length,
  "waiting",
)

/** The pages of the sessions: the core has them, as any plugin would. */
export const sessionsWeb = defineWebPlugin(sessions, {
  catalogs: [SessionsMessages],
  templates: sessionsTemplates,
  icon: MessagesSquare,
  pages: [
    { path: "/", component: SessionsPage, title: words("sessions") },
    { path: "/multiplex", component: MultiplexPage, title: words("multiplex"), layout: "fill" },
    { path: "/:id", component: SessionPage, title: words("session"), layout: "fill" },
  ],
  navigation: [
    { label: words("sessions"), icon: MessagesSquare, category: "claude", badge: all },
    {
      ...{ label: words("multiplex"), icon: LayoutGrid, category: "claude", order: 110 },
      path: "/multiplex",
      // Those that wait for me come before how many there are.
      badge: Atom.make((get): NavBadge | null => {
        const asked = get(waiting)
        return asked !== null && asked.count > 0 ? asked : get(open)
      }),
    },
  ],
})
