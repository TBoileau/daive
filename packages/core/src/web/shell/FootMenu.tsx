import { useLoadable } from "@daive/sdk/web"
import { Menu, type MenuEntry, StatusDot } from "@daive/ui"
import { useT, useText } from "@daive/ui/i18n/react"
import { ChevronsUpDown, Puzzle, Settings, Settings2 } from "lucide-react"
import { CoreMessages } from "../../shared/messages.ts"
import { byId, pluginHref, pluginsAtom } from "../plugins/plugins.ts"
import { THEMES } from "../settings/theme.ts"
import { useCoreValues } from "../settings/useCoreValues.ts"
import { useApp } from "./app.ts"

/**
 * At the very foot of the navigation, named after the project: Settings, the plugins and how they
 * are, the theme. A dot says that one of them does not run.
 */
export const FootMenu = ({ rail, path }: { readonly rail: boolean; readonly path: string }) => {
  const t = useT(CoreMessages)
  const text = useText()
  const { icons } = useApp()
  const { value } = useLoadable(pluginsAtom)
  const { values, save } = useCoreValues()
  const plugins = byId(value?.plugins ?? [])
  const wrong =
    value?.configProblem != null || plugins.some(({ problem }) => problem !== null)
      ? t("somethingWrong")
      : null
  const lit = path === "/settings" || path.startsWith("/settings/")
  const name = value?.project ?? t("menu")
  const items: ReadonlyArray<MenuEntry> = [
    { key: "settings", label: t("settings"), icon: Settings, href: "/settings" },
    { type: "separator", key: "plugins-line" },
    { type: "label", key: "plugins", label: t("plugins") },
    ...plugins.map(
      ({ id, name, on, problem }): MenuEntry => ({
        key: id,
        label: text(name),
        icon: icons.get(id) ?? Puzzle,
        href: pluginHref(id),
        description: (
          <span className="flex items-center gap-1.5">
            <StatusDot
              size={6}
              tone={problem !== null ? "danger" : on ? "success" : "neutral"}
              label=""
            />
            {t(problem !== null ? "pluginFailed" : on ? "pluginRuns" : "pluginOff")}
          </span>
        ),
      }),
    ),
    { type: "separator", key: "theme-line" },
    { type: "label", key: "theme", label: t("theme") },
    ...THEMES.map(
      ({ value: theme, label }): MenuEntry => ({
        key: `theme-${theme}`,
        label: t(label),
        checked: theme === (values?.theme ?? "system"),
        onSelect: () => void save({ theme }),
      }),
    ),
  ]
  return (
    <Menu
      items={plugins.length === 0 ? items.filter(({ key }) => !key.startsWith("plugins")) : items}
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
