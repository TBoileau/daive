import { navigate, useLoadable } from "@daive/sdk/web"
import { toast } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { useEffect, useRef } from "react"
import { ORCHESTRATOR_PAGE, SPACES, spaceHref } from "../../shared/spaces.ts"
import { SpacesMessages } from "../../shared/spacesMessages.ts"
import { settingsAtom } from "../settings/settings.ts"
import { activeOf, spacesAtom } from "./client.ts"

/** The browser may say it while I am elsewhere, once I let it. */
export const canNotify = () => typeof Notification !== "undefined"

/** Says what starts to wait for me in a space I am not looking at. */
export const Notifier = () => {
  const t = useT(SpacesMessages)
  const { value } = useLoadable(spacesAtom)
  const { value: settings } = useLoadable(settingsAtom(SPACES))
  const isOn = settings?.values.notify !== false
  /** What waited the last time; `null` before the first: that one is no news. */
  const before = useRef<ReadonlySet<string> | null>(null)
  useEffect(() => {
    if (value === undefined) return
    const all = activeOf(value.spaces).flatMap((space) =>
      space.waiting
        .filter(({ blocks }) => blocks)
        .map((item) => ({ space, item, key: `${space.id} ${item.plugin} ${item.id}` })),
    )
    const known = before.current
    before.current = new Set(all.map(({ key }) => key))
    if (known === null || !isOn) return
    for (const { space, item, key } of all) {
      if (known.has(key)) continue
      const href = spaceHref(space.id, ORCHESTRATOR_PAGE)
      if (location.pathname === href && document.hasFocus()) continue
      const title = t("waitsIn", { space: space.name, what: item.title })
      if (!canNotify() || Notification.permission !== "granted" || document.hasFocus()) {
        toast({ key, tone: "warning", title, href })
        continue
      }
      const shown = new Notification(title, { tag: key })
      shown.onclick = () => {
        window.focus()
        navigate(href)
        shown.close()
      }
    }
  }, [value, isOn, t])
  return null
}
