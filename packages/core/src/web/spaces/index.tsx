import { countBadge, defineWebPlugin } from "@daive/sdk/web"
import { Orbit } from "lucide-react"
import { spaces } from "../../shared/spaces.ts"
import { SpacesMessages } from "../../shared/spacesMessages.ts"
import { activeOf, spacesAtom } from "./client.ts"
import { Notifier } from "./Notifier.tsx"
import { NewSpacePage, SpacePage } from "./SpacePage.tsx"
import { SpacesPage } from "./SpacesPage.tsx"

const words = SpacesMessages.text

/** The pages of the spaces: the core has them, as any plugin would. */
export const spacesWeb = defineWebPlugin(spaces, {
  catalogs: [SpacesMessages],
  icon: Orbit,
  background: Notifier,
  pages: [
    { path: "/", component: SpacesPage, title: words("spaces") },
    { path: "/+new", component: NewSpacePage, title: words("newSpace") },
    { path: "/:id", component: SpacePage, title: words("space") },
    { path: "/:id/:page", component: SpacePage, title: words("space") },
  ],
  navigation: [
    {
      ...{ label: words("spaces"), icon: Orbit, category: "work", order: 5 },
      badge: countBadge(spacesAtom, ({ spaces }) => activeOf(spaces).length),
    },
  ],
})
