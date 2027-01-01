import { ContextMenu as RadixContextMenu } from "radix-ui"
import type { ReactElement } from "react"
import { cx } from "../internal/cx.ts"
import { present } from "../internal/present.ts"
import { KeyCombo } from "../primitives/Kbd.tsx"
import type { MenuEntry } from "./Menu.tsx"
import { MENU_ITEM, POPOVER_SURFACE } from "./surface.ts"

export interface ContextMenuProps {
  /** What a right click opens it on: one element that takes a `ref`. */
  readonly children: ReactElement
  /** The entries of a `Menu`: give the same list to the row's own "More" button. */
  readonly items: ReadonlyArray<MenuEntry>
  readonly "aria-label"?: string | undefined
}

/**
 * A menu on right click, or on the keyboard's menu key. A shortcut, never the only way: the same
 * actions are in a visible `Menu`. Entries with `items` are left to that menu.
 */
export const ContextMenu = ({ children, items, ...aria }: ContextMenuProps) => (
  <RadixContextMenu.Root>
    <RadixContextMenu.Trigger asChild>{children}</RadixContextMenu.Trigger>
    <RadixContextMenu.Portal>
      <RadixContextMenu.Content
        aria-label={aria["aria-label"]}
        collisionPadding={8}
        loop
        className={cx(
          POPOVER_SURFACE,
          "min-w-48 max-w-80 p-1 origin-(--radix-context-menu-content-transform-origin)",
        )}
      >
        {items.map((entry) => {
          if (entry.type === "separator") {
            return (
              <RadixContextMenu.Separator key={entry.key} className="-mx-1 my-1 h-px bg-subtle" />
            )
          }
          if (entry.type === "label") {
            return (
              <RadixContextMenu.Label
                key={entry.key}
                className="px-2 pt-2 pb-1 text-caption text-tertiary"
              >
                {entry.label}
              </RadixContextMenu.Label>
            )
          }
          if (entry.type === "choice" || entry.items !== undefined) return null
          const Icon = entry.icon
          const danger = entry.tone === "danger"
          const blocked = entry.disabled === true || present(entry.disabledReason)
          const link = entry.href !== undefined && !blocked
          const body = (
            <>
              {Icon ? (
                <Icon
                  aria-hidden
                  className={cx("size-4 shrink-0", !danger && !blocked && "text-secondary")}
                />
              ) : null}
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate">{entry.label}</span>
                {present(entry.disabledReason) ? (
                  <span className="text-small text-tertiary">{entry.disabledReason}</span>
                ) : null}
              </span>
              {entry.shortcut === undefined ? null : (
                <KeyCombo keys={entry.shortcut} className="ml-4 shrink-0" />
              )}
            </>
          )
          return (
            <RadixContextMenu.Item
              key={entry.key}
              aria-disabled={blocked || undefined}
              onSelect={(event) => {
                // Still reachable, so that its reason is read; choosing it does nothing.
                if (blocked) event.preventDefault()
                else entry.onSelect?.()
              }}
              asChild={link}
              className={cx(
                MENU_ITEM,
                danger && !blocked && "text-danger data-highlighted:bg-danger-soft",
                blocked && "cursor-not-allowed text-disabled",
                present(entry.disabledReason) && "items-start [&>svg]:mt-0.5",
              )}
            >
              {link ? <a href={entry.href}>{body}</a> : body}
            </RadixContextMenu.Item>
          )
        })}
      </RadixContextMenu.Content>
    </RadixContextMenu.Portal>
  </RadixContextMenu.Root>
)
