import { ChevronDown } from "lucide-react"
import { type ReactNode, useEffect, useId, useRef } from "react"
import { cx } from "../internal/cx.ts"
import { GroupLabel } from "../layout/Notes.tsx"
import { Menu, type MenuEntry } from "../overlay/Menu.tsx"
import { Button } from "../primitives/Button.tsx"
import type { LucideIcon } from "../types.ts"

/** A place of a page's own menu: an address. */
export interface PageMenuPlace {
  readonly href: string
  readonly label: string
  readonly icon?: LucideIcon | undefined
  /** What it holds, in grey on the right; nothing for 0. */
  readonly count?: number | undefined
  /** On the right: a dot that says something is wrong there. Named, for who does not see it. */
  readonly mark?: ReactNode
}

export interface PageMenuItem extends PageMenuPlace {
  /** The places inside it, shown while it is the current one. */
  readonly places?: ReadonlyArray<PageMenuPlace> | undefined
}

export interface PageMenuGroup {
  readonly key: string
  readonly title?: string | undefined
  readonly items: ReadonlyArray<PageMenuItem>
}

export interface PageMenuProps {
  readonly groups: ReadonlyArray<PageMenuGroup>
  /** The `href` of the item shown. */
  readonly current: string
  /** The `href` of the place shown inside it. */
  readonly place?: string | undefined
  readonly "aria-label": string
  /** Names the menu of the places on a narrow page. */
  readonly placesLabel?: string | undefined
  /** What the current item shows. */
  readonly children: ReactNode
}

const LINK =
  "group/link flex w-full min-w-0 items-center rounded-md transition-colors duration-fast focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus"

const Place = ({
  place: { href, label, icon: Icon, count = 0, mark },
  current,
  /** Its own places carry the highlight. */
  quiet = false,
  size,
}: {
  readonly place: PageMenuPlace
  readonly current: false | "page" | "true"
  readonly quiet?: boolean
  readonly size: "sm" | "md"
}) => (
  <a
    href={href}
    aria-current={current || undefined}
    className={cx(
      LINK,
      size === "md" ? "h-8 gap-2.5 px-2.5 text-body" : "h-7 gap-2 px-2 text-small",
      current ? "font-medium text-primary" : "text-secondary hover:text-primary",
      current && !quiet ? "bg-selected" : "hover:bg-hover",
    )}
  >
    {Icon === undefined ? null : (
      <Icon
        aria-hidden
        className={cx(
          "shrink-0",
          size === "md" ? "size-4" : "size-3.5",
          current ? "text-accent" : "text-tertiary group-hover/link:text-secondary",
        )}
      />
    )}
    <span className="min-w-0 flex-1 truncate">{label}</span>
    {mark}
    {count === 0 ? null : (
      <span className="text-caption font-normal tabular-nums text-tertiary">{count}</span>
    )}
  </a>
)

/**
 * A page made of many, with their menu beside the one shown: Settings. The menu follows the
 * scroll; under 720 px it folds into buttons above the page.
 */
export const PageMenu = ({
  groups,
  current,
  place,
  "aria-label": label,
  placesLabel,
  children,
}: PageMenuProps) => {
  const titles = useId()
  const nav = useRef<HTMLElement>(null)
  useEffect(() => {
    // A long menu opens on the item shown, not on its top. `scrollIntoView` would move the page too.
    const menu = nav.current
    const shown = menu?.querySelector<HTMLElement>("[aria-current=page]")
    if (menu == null || shown == null) return
    const top = shown.offsetTop - menu.offsetTop
    if (top < menu.scrollTop || top + shown.offsetHeight > menu.scrollTop + menu.clientHeight) {
      menu.scrollTop = top - menu.clientHeight / 3
    }
  }, [current])
  const here = groups.flatMap(({ items }) => items).find(({ href }) => href === current)
  const places = here?.places ?? []
  const inside = places.find(({ href }) => href === place)
  // The button says which one is shown.
  const entry = ({ href, label, icon }: PageMenuPlace): MenuEntry => ({
    key: href,
    label,
    icon,
    href,
  })
  return (
    <div className="@container">
      <div className="flex flex-col gap-6 @[720px]:flex-row @[720px]:gap-10">
        <nav
          ref={nav}
          aria-label={label}
          className="sticky top-4 hidden max-h-[calc(var(--page-frame-height,100vh)-2rem)] w-56 shrink-0 self-start overflow-y-auto overscroll-contain pb-4 [scrollbar-width:thin] @[720px]:block"
        >
          {groups.map(({ key, title, items }) => (
            <div key={key} className="not-first:mt-5">
              {title === undefined ? null : (
                <GroupLabel as="div" id={`${titles}-${key}`} className="mb-1 px-2.5">
                  {title}
                </GroupLabel>
              )}
              <ul
                aria-labelledby={title === undefined ? undefined : `${titles}-${key}`}
                className="flex flex-col gap-px"
              >
                {items.map((item) => {
                  const own = item.href === current ? (item.places ?? []) : []
                  return (
                    <li key={item.href}>
                      <Place
                        size="md"
                        place={item}
                        current={item.href === current && "page"}
                        quiet={own.length > 0}
                      />
                      {own.length === 0 ? null : (
                        <ul className="mt-0.5 mb-2 ml-[17px] flex flex-col gap-px border-l border-subtle pl-2">
                          {own.map((one) => (
                            <li key={one.href}>
                              <Place size="sm" place={one} current={one.href === place && "true"} />
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </nav>
        <div className="flex flex-wrap items-center gap-2 @[720px]:hidden">
          <Menu
            aria-label={label}
            trigger={
              <Button icon={here?.icon} iconEnd={ChevronDown}>
                {here?.label ?? label}
              </Button>
            }
            items={groups.flatMap(
              ({ key, title, items }, index): ReadonlyArray<MenuEntry> => [
                ...(index === 0 ? [] : [{ type: "separator" as const, key: `${key}-line` }]),
                ...(title === undefined ? [] : [{ type: "label" as const, key, label: title }]),
                ...items.map(entry),
              ],
            )}
          />
          {places.length === 0 ? null : (
            <Menu
              aria-label={placesLabel}
              trigger={
                <Button variant="ghost" icon={inside?.icon} iconEnd={ChevronDown}>
                  {inside?.label ?? placesLabel}
                </Button>
              }
              items={places.map(entry)}
            />
          )}
        </div>
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </div>
  )
}
