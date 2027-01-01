import { literal } from "@daive/sdk/i18n"
import { defineWebPlugin } from "@daive/sdk/web"
import { StickyNote } from "lucide-react"
import { notes } from "./plugin.ts"

export default defineWebPlugin(notes, {
  pages: [
    { path: "/", component: () => <h1>All the notes</h1>, title: literal("Notes") },
    {
      path: "/:id",
      component: ({ params }) => <h1 className="mt-[13px]">Note {params.id}</h1>,
      title: literal("Note"),
    },
  ],
  navigation: [{ label: literal("Notes"), icon: StickyNote }],
})
