import { X } from "lucide-react"
import { Dialog as RadixDialog } from "radix-ui"
import type { ReactNode } from "react"
import { cx } from "../internal/cx.ts"
import { useT } from "../internal/i18n.tsx"
import { present } from "../internal/present.ts"
import { useOpener } from "../internal/useOpener.ts"
import { ComponentsMessages } from "../messages.ts"
import { IconButton } from "../primitives/IconButton.tsx"

const SIDES = {
  right:
    "inset-y-2 right-2 w-[440px] max-w-[calc(100vw-16px)] [--sheet-from:translateX(calc(100%+8px))]",
  left: "inset-y-2 left-2 w-[320px] max-w-[calc(100vw-16px)] [--sheet-from:translateX(calc(-100%-8px))]",
  bottom:
    "inset-x-2 bottom-2 mx-auto max-h-[85vh] max-w-2xl [--sheet-from:translateY(calc(100%+8px))]",
} as const

export interface SheetProps {
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
  readonly title: ReactNode
  readonly description?: ReactNode
  /** The edge it comes from: `right` for a detail, `left` for the navigation, `bottom` on a phone. */
  readonly side?: keyof typeof SIDES | undefined
  /** Buttons, right-aligned, the primary last. */
  readonly footer?: ReactNode
  readonly trigger?: ReactNode
  /** No padding around the content (a navigation, a list with its own). */
  readonly flush?: boolean | undefined
  readonly children: ReactNode
  readonly className?: string | undefined
}

/**
 * A panel that slides from an edge, over the page: a detail one looks at without leaving the list,
 * the navigation on a narrow window. Modal: focus trapped, Esc and a click outside close it.
 */
export const Sheet = ({
  open,
  onOpenChange,
  title,
  description,
  side = "right",
  footer,
  trigger,
  flush = false,
  children,
  className,
}: SheetProps) => {
  const t = useT(ComponentsMessages)
  const opener = useOpener()
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      {trigger === undefined ? null : <RadixDialog.Trigger asChild>{trigger}</RadixDialog.Trigger>}
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="fixed inset-0 z-50 bg-scrim backdrop-blur-[2px] data-[state=closed]:animate-fade-out data-[state=open]:animate-fade-in" />
        <RadixDialog.Content
          {...(description === undefined ? { "aria-describedby": undefined } : {})}
          onOpenAutoFocus={opener.remember}
          onCloseAutoFocus={(event) => {
            if (trigger === undefined && opener.giveBack()) event.preventDefault()
          }}
          className={cx(
            "fixed z-50 flex flex-col overflow-hidden rounded-2xl border border-default bg-overlay text-primary shadow-lg outline-hidden",
            "data-[state=closed]:animate-sheet-out data-[state=open]:animate-sheet-in",
            SIDES[side],
            className,
          )}
        >
          <header className="flex items-start gap-3 border-b border-subtle py-4 pr-14 pl-5">
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <RadixDialog.Title className="text-title text-primary">{title}</RadixDialog.Title>
              {description === undefined ? null : (
                <RadixDialog.Description className="text-small text-secondary">
                  {description}
                </RadixDialog.Description>
              )}
            </div>
          </header>
          <div className={cx("min-h-0 flex-1 overflow-y-auto", !flush && "px-5 py-4")}>
            {children}
          </div>
          {!present(footer) ? null : (
            <footer className="flex items-center justify-end gap-2 border-t border-subtle px-5 py-4">
              {footer}
            </footer>
          )}
          <IconButton
            icon={X}
            label={t("close")}
            size="sm"
            tooltip={false}
            onClick={() => onOpenChange(false)}
            className="absolute top-3.5 right-4"
          />
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  )
}
