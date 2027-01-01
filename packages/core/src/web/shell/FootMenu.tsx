import { useLoadable } from "@daive/sdk/web"
import { Menu, type MenuEntry, StatusDot } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { ChevronsUpDown, Palette, Settings, Settings2 } from "lucide-react"
import { CoreMessages } from "../../shared/messages.ts"
import { pluginsAtom } from "../plugins/plugins.ts"
import type { CoreValues } from "../settings/settings.ts"
import { THEMES } from "../settings/theme.ts"
import { useCoreValues } from "../settings/useCoreValues.ts"

/**
 * At the very foot of the navigation, named after the project: Settings and the theme. A dot says
 * that a plugin does not run.
 */
export const FootMenu = ({ rail, path }: { readonly rail: boolean; readonly path: string }) => {
  const t = useT(CoreMessages)
  const { value } = useLoadable(pluginsAtom)
  const { values, save } = useCoreValues()
  const wrong =
    value?.configProblem != null || value?.plugins.some(({ problem }) => problem !== null)
      ? t("somethingWrong")
      : null
  const lit = path === "/settings" || path.startsWith("/settings/")
  const name = value?.project ?? t("menu")
  const items: ReadonlyArray<MenuEntry> = [
    { key: "settings", label: t("settings"), icon: Settings, href: "/settings" },
    { type: "separator", key: "line" },
    {
      type: "choice",
      key: "theme",
      label: t("theme"),
      icon: Palette,
      value: values?.theme ?? "system",
      // What the menu gives back is one of `THEMES`.
      onChange: (theme) => void save({ theme: theme as CoreValues["theme"] }),
      options: THEMES.map((theme) => ({ ...theme, label: t(theme.label) })),
    },
  ]
  return (
    <Menu
      width="actions"
      items={items}
      side={rail ? "right" : "top"}
      align={rail ? "end" : "start"}
      aria-label={t("menu")}
      trigger={
        <button
          type="button"
          aria-label={[t("menuOf", { project: name }), wrong].filter(Boolean).join(". ")}
          title={rail ? name : undefined}
          className={`flex h-9 min-w-0 items-center rounded-lg text-body font-medium transition-colors duration-fast focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus ${
            rail ? "w-10 justify-center" : "w-full gap-2.5 px-2"
          } ${
            lit
              ? "bg-selected text-primary"
              : "text-secondary hover:bg-hover hover:text-primary data-[state=open]:bg-hover"
          }`}
        >
          <span className="relative flex shrink-0">
            <Settings2 aria-hidden className={`size-4 ${lit ? "text-accent" : "text-tertiary"}`} />
            {wrong === null ? null : (
              <span
                aria-hidden
                className="absolute -right-1 -bottom-1 flex ring-2 ring-canvas rounded-full"
              >
                <StatusDot size={6} tone="danger" label="" />
              </span>
            )}
          </span>
          {rail ? null : (
            <>
              <span className="min-w-0 flex-1 truncate text-left">{name}</span>
              <ChevronsUpDown aria-hidden className="size-3.5 shrink-0 text-tertiary" />
            </>
          )}
        </button>
      }
    />
  )
}
