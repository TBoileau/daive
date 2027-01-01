import { HoverCard as RadixHoverCard } from "radix-ui"
import type { ReactElement, ReactNode } from "react"
import { cx } from "../internal/cx.ts"
import { POPOVER_SURFACE } from "./surface.ts"

export interface HoverCardProps {
  /** A link: what the card shows must also be at its end, for who has no pointer. */
  readonly trigger: ReactElement
  readonly children: ReactNode
  readonly side?: "top" | "right" | "bottom" | "left" | undefined
  readonly align?: "start" | "center" | "end" | undefined
  readonly open?: boolean | undefined
  readonly onOpenChange?: ((open: boolean) => void) | undefined
  readonly className?: string | undefined
}

/** A look at what is behind a link, after 400 ms on it: a person, a file, a page. */
export const HoverCard = ({
  trigger,
  children,
  side = "bottom",
  align = "start",
  open,
  onOpenChange,
  className,
}: HoverCardProps) => (
  <RadixHoverCard.Root
    openDelay={400}
    closeDelay={150}
    {...(open === undefined ? {} : { open })}
    {...(onOpenChange === undefined ? {} : { onOpenChange })}
  >
    <RadixHoverCard.Trigger asChild>{trigger}</RadixHoverCard.Trigger>
    <RadixHoverCard.Portal>
      <RadixHoverCard.Content
        side={side}
        align={align}
        sideOffset={6}
        collisionPadding={8}
        className={cx(
          POPOVER_SURFACE,
          "w-72 max-w-[calc(100vw-16px)] p-4 text-body",
          "origin-(--radix-hover-card-content-transform-origin)",
          className,
        )}
      >
        {children}
      </RadixHoverCard.Content>
    </RadixHoverCard.Portal>
  </RadixHoverCard.Root>
)
