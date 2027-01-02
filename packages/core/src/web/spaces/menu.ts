import type { Text } from "@daive/sdk/i18n"
import { actionIconOf } from "@daive/ui"
import type { LucideIcon } from "@daive/ui/types"
import { Bot, LayoutDashboard } from "lucide-react"
import {
  HOME_PAGE,
  type ListedSpace,
  ORCHESTRATOR_PAGE,
  type SpacePage,
  spaceHref,
} from "../../shared/spaces.ts"
import { SpacesMessages } from "../../shared/spacesMessages.ts"

export interface MenuPage {
  readonly key: string
  readonly label: Text
  readonly icon: LucideIcon
}

/** The pages a menu may hold: those of every space, then mine. */
export const pagesOf = (pages: ReadonlyArray<SpacePage>): ReadonlyArray<MenuPage> => [
  { key: HOME_PAGE, label: SpacesMessages.text("homePage"), icon: LayoutDashboard },
  ...pages.map(({ id, name, icon }) => ({
    ...{ key: id, label: { literal: name } },
    icon: actionIconOf(icon),
  })),
  { key: ORCHESTRATOR_PAGE, label: SpacesMessages.text("orchestrator"), icon: Bot },
]

/** The entries of its menu, in its order. One of a plugin that is not there is left out. */
export const entriesOf = <Entry extends { readonly href: string }>(
  { id, menu, pages }: Pick<ListedSpace, "id" | "menu" | "pages">,
  ofDaive: ReadonlyArray<Entry>,
) => {
  const own = pagesOf(pages)
  return menu.flatMap((key): ReadonlyArray<Entry | (MenuPage & { readonly href: string })> => {
    if (key.startsWith("/")) return ofDaive.filter(({ href }) => href === key)
    return own
      .filter((page) => page.key === key)
      .map((page) => ({ ...page, href: spaceHref(id, key) }))
  })
}
