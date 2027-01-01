import { navigate } from "@daive/sdk/web"
import { useEffect } from "react"

/** The link a click follows inside the app, `null` when the browser must do it. */
const appLinkOf = (event: MouseEvent): HTMLAnchorElement | null => {
  if (event.defaultPrevented || event.button !== 0) return null
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return null
  const link = event.target instanceof Element ? event.target.closest("a") : null
  if (link === null || link.href === "" || link.hasAttribute("download")) return null
  if ((link.target !== "" && link.target !== "_self") || link.origin !== location.origin)
    return null
  if (link.pathname.startsWith("/api/")) return null
  const samePage = link.pathname === location.pathname && link.search === location.search
  return samePage && link.hash !== "" ? null : link
}

/** Follows the plain links of the app without loading it again, wherever they are on the page. */
export const useAppLinks = () => {
  useEffect(() => {
    const follow = (event: MouseEvent) => {
      const link = appLinkOf(event)
      if (link === null) return
      event.preventDefault()
      if (link.href !== location.href) navigate(link.pathname + link.search + link.hash)
    }
    document.addEventListener("click", follow)
    return () => document.removeEventListener("click", follow)
  }, [])
}
