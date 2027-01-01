import { Menu as MenuIcon, PanelLeftClose, PanelLeftOpen, PanelRight } from "lucide-react"
import { type ReactNode, useEffect, useEffectEvent, useRef, useState } from "react"
import { cx } from "../internal/cx.ts"
import { useT } from "../internal/i18n.tsx"
import { useControllable } from "../internal/useControllable.ts"
import { useMediaQuery } from "../internal/useMediaQuery.ts"
import { ComponentsMessages } from "../messages.ts"
import { Sheet } from "../overlay/Sheet.tsx"
import { IconButton } from "../primitives/IconButton.tsx"
import { SplitPane } from "./SplitPane.tsx"

export interface AppShellProps {
  /** The navigation, usually a `Sidebar`, given whether it is a rail. */
  readonly sidebar: (state: { readonly rail: boolean }) => ReactNode
  /** Over everything: a sandbox's line, a lost connection. */
  readonly banner?: ReactNode
  /** In the top bar: the page's path on the left, controls on the right. Without both, no bar
   * from 768 px on. */
  readonly top?: ReactNode
  readonly topEnd?: ReactNode
  /** On the right, beside the page: an assistant, a detail. Below 1100 px there is no room for
   * both: it waits in a sheet, behind a button of the top bar. */
  readonly panel?: ReactNode
  /** Names the panel: its handle, its button and its sheet. */
  readonly panelLabel?: string | undefined
  /**
   * Whether the panel shows, beside the page or in its sheet, when the app says so: an `aside`
   * button then opens it. Left out, it always shows beside the page, and a button opens the sheet.
   */
  readonly panelOpen?: boolean | undefined
  readonly onPanelOpenChange?: ((open: boolean) => void) | undefined
  /** A narrow bar at the far right: `RailButton`s, `top` and `foot`. In the top bar below 768 px. */
  readonly aside?:
    | { readonly label: string; readonly top?: ReactNode; readonly foot?: ReactNode }
    | undefined
  /** At the bottom, under the page. */
  readonly footer?: ReactNode
  readonly rail?: boolean | undefined
  readonly defaultRail?: boolean | undefined
  readonly onRailChange?: ((rail: boolean) => void) | undefined
  /** The page's address: when it changes, the navigation opened on a narrow window closes. */
  readonly location?: string | undefined
  /** `scroll`: the frame scrolls; `fill`: the page's panes manage their own. */
  readonly layout?: "scroll" | "fill" | undefined
  /** `screen` for an app, `parent` inside a box of its own. */
  readonly height?: "screen" | "parent" | undefined
  readonly children: ReactNode
  readonly className?: string | undefined
}

/**
 * The frame of an app: the navigation on the canvas, the page in a card that floats beside it, and
 * what unfolds on its right. Below 768 px the navigation is behind a button, in a sheet.
 */
export const AppShell = ({
  sidebar,
  banner,
  top,
  topEnd,
  panel,
  panelLabel,
  panelOpen: givenPanelOpen,
  onPanelOpenChange,
  aside,
  footer,
  rail: givenRail,
  defaultRail = false,
  onRailChange,
  location,
  layout = "scroll",
  height = "screen",
  children,
  className,
}: AppShellProps) => {
  const t = useT(ComponentsMessages)
  const wide = useMediaQuery("(min-width: 768px)")
  const [rail, setRail] = useControllable(givenRail, defaultRail, onRailChange)
  const roomy = useMediaQuery("(min-width: 1100px)")
  const [open, setOpen] = useState(false)
  const [panelOpen, setPanelOpen] = useControllable(givenPanelOpen, false, onPanelOpenChange)
  const main = useRef<HTMLElement | null>(null)
  // A page followed from the sheet closes it.
  useEffect(() => setOpen(false), [location, wide])
  const folds = givenPanelOpen !== undefined
  const hasPanel = panel !== undefined && panel !== null && panel !== false
  const beside = hasPanel && roomy && (!folds || panelOpen)
  const behind = hasPanel && !roomy
  const closePanel = useEffectEvent(() => {
    if (panelOpen) setPanelOpen(false)
  })
  // Its sheet has no place on a wide window, and a narrow one is never covered by itself.
  useEffect(() => {
    if (folds !== roomy) closePanel()
  }, [folds, roomy])
  const opener = hasPanel && (folds ? aside === undefined && !panelOpen : !roomy)
  const panelName = panelLabel ?? t("sidePanel")
  const bar = top !== undefined || topEnd !== undefined || !wide || opener
  return (
    <div
      className={cx(
        "flex flex-col overflow-hidden bg-canvas text-primary",
        height === "screen" ? "h-dvh" : "h-full",
        className,
      )}
    >
      {/* A button, not a link: the address may belong to a router. */}
      <button
        type="button"
        onClick={() => main.current?.focus()}
        className="sr-only z-50 rounded-lg bg-overlay px-3 py-2 text-body font-medium text-primary shadow-md focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:outline-2 focus:outline-focus"
      >
        {t("skipToContent")}
      </button>
      {banner}
      <div className="flex min-h-0 flex-1">
        {wide ? sidebar({ rail }) : null}
        <SplitPane
          id="app-shell"
          className="min-w-0 flex-1"
          panes={[
            {
              id: "page",
              min: roomy ? 480 : 0,
              default: "fill",
              children: (
                <div className={cx("flex h-full min-w-0 flex-col gap-2 p-2", wide && "pl-0")}>
                  <div className="flex min-h-0 flex-1 flex-col overflow-clip rounded-2xl bg-surface shadow-sm ring-1 ring-default">
                    {bar ? (
                      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-subtle px-3">
                        {wide ? (
                          <IconButton
                            icon={rail ? PanelLeftOpen : PanelLeftClose}
                            label={t(rail ? "expandNavigation" : "collapseNavigation")}
                            aria-expanded={!rail}
                            onClick={() => setRail(!rail)}
                          />
                        ) : (
                          <IconButton
                            icon={MenuIcon}
                            label={t("openNavigation")}
                            aria-haspopup="dialog"
                            onClick={() => setOpen(true)}
                          />
                        )}
                        <div className="flex min-w-0 flex-1 items-center gap-2">{top}</div>
                        <div className="flex shrink-0 items-center gap-1">
                          {topEnd}
                          {aside === undefined || wide ? null : (
                            // biome-ignore lint/a11y/useSemanticElements: a group of buttons, not a form's fieldset.
                            <div
                              role="group"
                              aria-label={aside.label}
                              className="flex items-center gap-1"
                            >
                              {aside.foot}
                              {aside.top}
                            </div>
                          )}
                          {opener ? (
                            <IconButton
                              icon={PanelRight}
                              label={panelName}
                              aria-haspopup={roomy ? undefined : "dialog"}
                              onClick={() => setPanelOpen(true)}
                            />
                          ) : null}
                        </div>
                      </div>
                    ) : null}
                    <main
                      ref={main}
                      tabIndex={-1}
                      className={cx(
                        "relative min-h-0 flex-1 outline-hidden",
                        layout === "fill" ? "overflow-clip" : "overflow-y-auto",
                      )}
                    >
                      {children}
                    </main>
                  </div>
                  {footer === undefined ? null : (
                    <div className="flex shrink-0 items-center justify-end gap-1">{footer}</div>
                  )}
                </div>
              ),
            },
            {
              id: beside ? "panel" : "folded",
              min: 320,
              max: 760,
              default: 400,
              label: panelName,
              collapsed: beside ? undefined : 0,
              children: beside ? (
                <div className="h-full bg-canvas py-2 pr-2">
                  <div className="h-full overflow-clip rounded-2xl bg-surface shadow-sm ring-1 ring-default">
                    {panel}
                  </div>
                </div>
              ) : null,
            },
          ]}
        />
        {aside === undefined || !wide ? null : (
          <aside
            aria-label={aside.label}
            className="flex w-14 shrink-0 flex-col items-center gap-2 py-3 pr-1"
          >
            {aside.top}
            <div className="mt-auto flex flex-col items-center gap-2">{aside.foot}</div>
          </aside>
        )}
      </div>
      {wide ? null : (
        <Sheet side="left" open={open} onOpenChange={setOpen} title={t("navigation")} flush>
          {sidebar({ rail: false })}
        </Sheet>
      )}
      {behind ? (
        <Sheet open={panelOpen} onOpenChange={setPanelOpen} title={panelName} flush>
          {panel}
        </Sheet>
      ) : null}
    </div>
  )
}
