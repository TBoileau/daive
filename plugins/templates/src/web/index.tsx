import { literal } from "@daive/sdk/i18n"
import { countBadge, defineWebPlugin } from "@daive/sdk/web"
import { actionIconOf } from "@daive/ui"
import { AsyncResult, Atom } from "effect/reactivity"
import { LayoutTemplate, PanelsTopLeft } from "lucide-react"
import { TemplatesMessages } from "../shared/messages.ts"
import { PAGE_ICON, pageHref } from "../shared/page.ts"
import { templates } from "../shared/plugin.ts"
import { MINE } from "../shared/template.ts"
import { pagesAtom, templatesAtom } from "./client.ts"
import { Mine } from "./Mine.tsx"
import { EditPage, NewPage } from "./PageEditor.tsx"
import { PagePage } from "./PagePage.tsx"
import { PagesPage } from "./PagesPage.tsx"
import { TemplatePage } from "./TemplatePage.tsx"
import { TemplatesPage } from "./TemplatesPage.tsx"

const words = TemplatesMessages.text

export default defineWebPlugin(templates, {
  catalogs: [TemplatesMessages],
  templates: { [MINE]: Mine },
  pages: [
    { path: "/", component: TemplatesPage, title: words("templates") },
    { path: "/pages", component: PagesPage, title: words("pages") },
    { path: "/pages/new", component: NewPage, title: words("newPage") },
    { path: "/pages/:id", component: PagePage, title: words("pages") },
    { path: "/pages/:id/edit", component: EditPage, title: words("pages") },
    { path: "/:id", component: TemplatePage, title: words("templates"), layout: "fill" },
  ],
  navigation: [
    {
      ...{ label: words("templates"), icon: LayoutTemplate, category: "interfaces", order: 10 },
      badge: countBadge(templatesAtom, ({ templates }) => templates.length),
    },
    {
      ...{ label: words("pages"), icon: PanelsTopLeft, path: "/pages" },
      ...{ category: "interfaces", order: 20 },
      badge: countBadge(pagesAtom, ({ pages }) => pages.length),
    },
  ],
  navigationSections: [
    {
      id: "pages",
      label: words("pages"),
      after: "interfaces",
      entries: Atom.make((get) => {
        const read = AsyncResult.getOrElse(get(pagesAtom), () => ({ pages: [] }))
        return read.pages.map(({ id, name, icon }) => ({
          label: literal(name),
          icon: actionIconOf(icon ?? PAGE_ICON),
          path: pageHref(id).slice("/templates".length),
        }))
      }),
    },
  ],
})
