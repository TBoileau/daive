import { ChevronDown, ChevronRight, CircleAlert } from "lucide-react"
import { type ReactNode, useId } from "react"
import { cx, focusRingInset } from "../internal/cx.ts"
import { useT } from "../internal/i18n.tsx"
import { useControllable } from "../internal/useControllable.ts"
import { ComponentsMessages } from "../messages.ts"
import { Tooltip } from "../overlay/Tooltip.tsx"
import { CountBadge } from "../primitives/Badge.tsx"
import { IconButton } from "../primitives/IconButton.tsx"
import { Skeleton } from "../primitives/Skeleton.tsx"
import type { LucideIcon } from "../types.ts"

export interface SidebarBadge {
  readonly count: number
  /** `waiting`: it waits for the reader, on a solid pill; `neutral`: a grey number. */
  readonly tone?: "neutral" | "waiting" | undefined
  /** Why the count could not be read: a mark says so instead of an old number. */
  readonly unreadable?: string | undefined
}

export interface SidebarItem {
  readonly key: string
  readonly label: string
  readonly icon: LucideIcon
  readonly href: string
  readonly badge?: SidebarBadge | null | undefined
  /** On hover and focus, on the right: "New session". */
  readonly action?:
    | { readonly label: string; readonly icon: LucideIcon; readonly onClick: () => void }
    | undefined
  /** Rows under it, one level deep, folded until asked. */
  readonly rows?: ReadonlyArray<SidebarRow> | undefined
}

export interface SidebarRow {
  readonly key: string
  readonly label: string
  readonly href: string
  /** Before the label: a `StatusDot`, a small icon. */
  readonly leading?: ReactNode
  readonly meta?: ReactNode
}

export interface SidebarGroup {
  readonly key: string
  /** Without a title, its items are always shown (the first group). */
  readonly title?: string | undefined
  readonly items: ReadonlyArray<SidebarItem>
  /** Rows kept for items still loading. */
  readonly pending?: number | undefined
}

export interface SidebarProps {
  readonly groups: ReadonlyArray<SidebarGroup>
  /** The `href` of the item or row shown. */
  readonly current: string
  /** Icons only, 56 px, each named by its tooltip. */
  readonly rail?: boolean | undefined
  /** On top: the brand, a search button. Given `rail` to follow it. */
  readonly header?: ReactNode
  /** At the bottom: the account, the theme. */
  readonly footer?: ReactNode
  /** The folded groups and the unfolded items, by key; its own state without them. */
  readonly folded?: ReadonlyArray<string> | undefined
  readonly onFoldedChange?: ((folded: ReadonlyArray<string>) => void) | undefined
  readonly unfolded?: ReadonlyArray<string> | undefined
  readonly onUnfoldedChange?: ((unfolded: ReadonlyArray<string>) => void) | undefined
  readonly "aria-label"?: string | undefined
  readonly className?: string | undefined
}

const ITEM = cx(
  "group/nav relative flex h-9 w-full items-center gap-3 rounded-lg text-body font-medium transition-colors duration-fast",
  focusRingInset,
)

const toggled = (keys: ReadonlyArray<string>, key: string) =>
  keys.includes(key) ? keys.filter((one) => one !== key) : [...keys, key]

const holds = (item: SidebarItem, current: string) =>
  item.href === current || item.rows?.some((row) => row.href === current) === true

const ItemBadge = ({ badge, rail }: { readonly badge: SidebarBadge; readonly rail: boolean }) => {
  const t = useT(ComponentsMessages)
  if (badge.unreadable !== undefined) {
    return (
      <span
        role="img"
        aria-label={badge.unreadable}
        title={badge.unreadable}
        className={cx("flex shrink-0 text-waiting-dot", rail && "absolute top-0.5 right-0.5")}
      >
        <CircleAlert aria-hidden className={rail ? "size-3" : "size-4"} />
      </span>
    )
  }
  // An icon alone has no room for a number: its dot is for what there is.
  if (rail && badge.count === 0) return null
  const waiting = badge.tone === "waiting"
  const label = t(waiting ? "navWaiting" : "navCount", { count: badge.count })
  if (!rail) {
    return (
      <CountBadge
        count={badge.count}
        max={999}
        tone={waiting ? "waiting" : "muted"}
        label={label}
      />
    )
  }
  return (
    <>
      <span
        aria-hidden
        className={cx(
          "absolute top-1 right-1 size-2 rounded-full ring-2 ring-canvas",
          waiting ? "bg-waiting-dot" : "bg-neutral-dot",
        )}
      />
      <span className="sr-only">{label}</span>
    </>
  )
}

const Item = ({
  item,
  current,
  rail,
  open,
  onToggle,
}: {
  readonly item: SidebarItem
  readonly current: string
  readonly rail: boolean
  readonly open: boolean
  readonly onToggle: () => void
}) => {
  const t = useT(ComponentsMessages)
  const rowsId = useId()
  const Icon = item.icon
  const here = item.href === current
  const lit = here || (holds(item, current) && !open)
  const foldable = !rail && item.rows !== undefined && item.rows.length > 0
  const actionable = !rail && item.action !== undefined
  const link = (
    <a
      href={item.href}
      aria-current={here ? "page" : undefined}
      className={cx(
        ITEM,
        rail ? "w-10 justify-center" : "px-3",
        foldable && actionable ? "pr-16" : foldable || actionable ? "pr-9" : false,
        lit
          ? "bg-raised text-primary shadow-xs ring-1 ring-default dark:bg-hover"
          : "text-secondary hover:bg-default/60 hover:text-primary",
      )}
    >
      <Icon
        aria-hidden
        className={cx(
          "size-4 shrink-0 transition-colors duration-fast",
          lit ? "text-accent" : "text-tertiary group-hover/nav:text-secondary",
        )}
      />
      <span className={rail ? "sr-only" : "min-w-0 flex-1 truncate"}>{item.label}</span>
      {item.badge == null ? null : <ItemBadge badge={item.badge} rail={rail} />}
    </a>
  )
  return (
    <li className="flex flex-col gap-0.5">
      {rail ? (
        <Tooltip content={item.label} side="right">
          {link}
        </Tooltip>
      ) : (
        <div className="group/entry relative">
          {link}
          {item.action === undefined ? null : (
            <IconButton
              icon={item.action.icon}
              label={item.action.label}
              size="sm"
              onClick={item.action.onClick}
              className={cx(
                "absolute! top-1 bg-canvas opacity-0 group-hover/entry:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100",
                foldable ? "right-8" : "right-1",
              )}
            />
          )}
          {foldable ? (
            <IconButton
              icon={open ? ChevronDown : ChevronRight}
              label={t(open ? "hideRows" : "showRows", { label: item.label })}
              size="sm"
              aria-expanded={open}
              aria-controls={rowsId}
              onClick={onToggle}
              className="absolute! top-1 right-1"
            />
          ) : null}
        </div>
      )}
      {foldable ? (
        <div
          id={rowsId}
          inert={!open}
          className={cx(
            "grid transition-[grid-template-rows,opacity] duration-base ease-out",
            open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
          )}
        >
          <ul className="ml-5 flex min-h-0 flex-col gap-px overflow-hidden border-l border-default pl-2">
            {item.rows?.map((row) => (
              <li key={row.key}>
                <a
                  href={row.href}
                  aria-current={row.href === current ? "page" : undefined}
                  className={cx(
                    "flex h-7 items-center gap-2 rounded-md px-2 text-small transition-colors duration-fast",
                    row.href === current
                      ? "bg-selected font-medium text-accent"
                      : "text-secondary hover:bg-default/60 hover:text-primary",
                    focusRingInset,
                  )}
                >
                  {row.leading}
                  <span className="min-w-0 flex-1 truncate">{row.label}</span>
                  {row.meta === undefined ? null : (
                    <span className="shrink-0 text-tertiary">{row.meta}</span>
                  )}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </li>
  )
}

const Group = ({
  group,
  current,
  rail,
  folded,
  onFold,
  unfolded,
  onUnfold,
}: {
  readonly group: SidebarGroup
  readonly current: string
  readonly rail: boolean
  readonly folded: boolean
  readonly onFold: () => void
  readonly unfolded: ReadonlyArray<string>
  readonly onUnfold: (key: string) => void
}) => {
  const t = useT(ComponentsMessages)
  const listId = useId()
  const closed = folded && !rail && group.title !== undefined
  // Folded, a group still shows where one is, and says what waits behind its other items.
  const items = closed ? group.items.filter((item) => holds(item, current)) : group.items
  const waiting = group.items.reduce(
    (sum, item) =>
      item.badge?.tone === "waiting" && item.badge.unreadable === undefined
        ? sum + item.badge.count
        : sum,
    0,
  )
  return (
    <div className="flex flex-col">
      {group.title === undefined ? null : rail ? (
        <span aria-hidden className="mx-2 mb-2 h-px bg-strong" />
      ) : (
        <button
          type="button"
          aria-expanded={!closed}
          aria-controls={listId}
          aria-label={
            closed && waiting > 0
              ? t("groupWaiting", { group: group.title, count: waiting })
              : group.title
          }
          onClick={onFold}
          className={cx(
            "group/fold mb-1 flex h-6 w-full items-center gap-1.5 rounded-md px-3 text-left text-caption font-semibold tracking-wider text-tertiary uppercase",
            "transition-colors duration-fast hover:text-primary",
            focusRingInset,
          )}
        >
          <span className="min-w-0 flex-1 truncate">{group.title}</span>
          {closed && waiting > 0 ? (
            <CountBadge count={waiting} tone="waiting" label={String(waiting)} />
          ) : null}
          <ChevronDown
            aria-hidden
            className={cx(
              "size-3.5 shrink-0 transition-[rotate,opacity] duration-base",
              closed
                ? "-rotate-90"
                : "opacity-0 group-hover/fold:opacity-100 group-focus-visible/fold:opacity-100",
            )}
          />
        </button>
      )}
      <ul id={listId} className="flex flex-col gap-0.5">
        {items.map((item) => (
          <Item
            key={item.key}
            item={item}
            current={current}
            rail={rail}
            open={!rail && unfolded.includes(item.key)}
            onToggle={() => onUnfold(item.key)}
          />
        ))}
        {Array.from({ length: closed ? 0 : (group.pending ?? 0) }, (_, index) => (
          <li
            key={`pending-${index}`}
            aria-hidden
            className={cx("flex h-9 items-center gap-3", rail ? "w-10 justify-center" : "px-3")}
          >
            <Skeleton className="size-4 rounded" />
            {rail ? null : <Skeleton className="h-3 w-24" />}
          </li>
        ))}
      </ul>
    </div>
  )
}

/**
 * The navigation of an app: groups that fold, items with what they count, their own action and
 * their rows; or a rail of icons. It only follows `current`: links are plain links, for any router.
 */
export const Sidebar = ({
  groups,
  current,
  rail = false,
  header,
  footer,
  folded: givenFolded,
  onFoldedChange,
  unfolded: givenUnfolded,
  onUnfoldedChange,
  className,
  ...aria
}: SidebarProps) => {
  const t = useT(ComponentsMessages)
  const [folded, setFolded] = useControllable<ReadonlyArray<string>>(
    givenFolded,
    [],
    onFoldedChange,
  )
  const [unfolded, setUnfolded] = useControllable<ReadonlyArray<string>>(
    givenUnfolded,
    [],
    onUnfoldedChange,
  )
  return (
    <div
      data-rail={rail ? "" : undefined}
      className={cx(
        "flex h-full shrink-0 flex-col bg-canvas transition-[width] duration-slow ease-out",
        rail ? "w-14" : "w-60",
        className,
      )}
    >
      {header === undefined ? null : (
        <div className={cx("flex flex-col gap-3 pt-3 pb-2", rail ? "items-center px-2" : "px-3")}>
          {header}
        </div>
      )}
      <nav
        aria-label={aria["aria-label"] ?? t("navigation")}
        className={cx(
          "flex min-h-0 flex-1 flex-col gap-4 overflow-x-hidden overflow-y-auto py-2 [scrollbar-width:thin]",
          "px-2",
        )}
      >
        {groups.map((group) => (
          <Group
            key={group.key}
            group={group}
            current={current}
            rail={rail}
            folded={folded.includes(group.key)}
            onFold={() => setFolded(toggled(folded, group.key))}
            unfolded={unfolded}
            onUnfold={(key) => setUnfolded(toggled(unfolded, key))}
          />
        ))}
      </nav>
      {footer === undefined ? null : (
        <div
          className={cx(
            "flex gap-1 border-t border-default py-2",
            rail ? "flex-col items-center px-2" : "items-center px-3",
          )}
        >
          {footer}
        </div>
      )}
    </div>
  )
}
