import type { NavBadge } from "@daive/sdk/contracts/ui"
import type { Text } from "@daive/sdk/i18n"
import { IconButton, Sidebar } from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import type { LucideIcon } from "@daive/ui/types"
import { LogOut, Settings } from "lucide-react"
import type { ReactNode } from "react"
import {
  type ListedSpace,
  ORCHESTRATOR_PAGE,
  SETTINGS_PAGE,
  spaceHref,
} from "../../shared/spaces.ts"
import { SpacesMessages } from "../../shared/spacesMessages.ts"
import { entryAt } from "../shell/routes.ts"
import { SpaceIcon } from "./look.tsx"
import { entriesOf } from "./menu.ts"

interface Entry {
  readonly href: string
  readonly label: Text
  readonly icon: LucideIcon
  readonly badge?: NavBadge | null | undefined
}

/** The navigation while I am in a space: its own menu, its settings, and the way out. */
export const SpaceNavigation = ({
  space,
  path,
  view,
  rail,
  ofDaive,
  footer,
  onLeave,
}: {
  readonly space: ListedSpace
  readonly path: string
  readonly view: string | null
  readonly rail: boolean
  /** All the navigation of Daive: the menu picks in it. */
  readonly ofDaive: ReadonlyArray<Entry>
  readonly footer: ReactNode
  readonly onLeave: () => void
}) => {
  const t = useT(SpacesMessages)
  const text = useText()
  const asked = spaceHref(space.id, ORCHESTRATOR_PAGE)
  const entries: ReadonlyArray<Entry> = entriesOf<Entry>(space, ofDaive)
  const settings = {
    ...{ href: spaceHref(space.id, SETTINGS_PAGE), label: SpacesMessages.text("settings") },
    icon: Settings,
  }
  const blocked = space.waiting.filter(({ blocks }) => blocks).length
  const itemOf = ({ href, label, icon, badge }: Entry) => {
    const shown: NavBadge | null | undefined =
      href === asked && blocked > 0 ? { count: blocked, tone: "waiting" } : badge
    return {
      ...{ key: href, label: text(label), icon, href },
      badge: shown && { ...shown, unreadable: shown.unreadable && text(shown.unreadable) },
    }
  }
  const leave = <IconButton icon={LogOut} size="sm" label={t("leave")} onClick={onLeave} />
  return (
    <Sidebar
      aria-label={space.name}
      current={entryAt([...entries, settings], path, view)?.href ?? ""}
      rail={rail}
      header={
        rail ? (
          leave
        ) : (
          <span className="flex h-8 min-w-0 items-center gap-2">
            <SpaceIcon space={space} size={24} />
            <span className="min-w-0 flex-1 truncate text-heading" title={space.name}>
              {space.name}
            </span>
            {leave}
          </span>
        )
      }
      footer={footer}
      groups={[
        { key: "space", items: entries.map(itemOf) },
        { key: "own", items: [itemOf(settings)] },
      ]}
    />
  )
}
