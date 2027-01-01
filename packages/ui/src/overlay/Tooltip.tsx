import { Tooltip as RadixTooltip, Slot } from "radix-ui"
import {
  type ComponentPropsWithRef,
  createContext,
  type ReactElement,
  type ReactNode,
  useContext,
} from "react"
import { cx } from "../internal/cx.ts"
import { KeyCombo } from "../primitives/Kbd.tsx"

const ProviderPresent = createContext(false)

/**
 * Shares one delay between the tooltips below it: 500 ms before the first, none when the pointer
 * moves from one to the next within 300 ms. The app puts it once at its root; a tooltip
 * without it still works, with its own delay.
 */
export const TooltipProvider = ({ children }: { readonly children: ReactNode }) => (
  <ProviderPresent value={true}>
    <RadixTooltip.Provider delayDuration={500} skipDelayDuration={300}>
      {children}
    </RadixTooltip.Provider>
  </ProviderPresent>
)

/** Passes what the trigger gets to its element; `silent` keeps the description Radix adds. */
const Target = ({
  silent,
  "aria-describedby": description,
  ...props
}: ComponentPropsWithRef<typeof Slot.Root> & { readonly silent: boolean }) => (
  <Slot.Root {...props} {...(silent ? {} : { "aria-describedby": description })} />
)

export interface TooltipProps {
  /** What the tooltip says; nothing (null, undefined, "") shows no tooltip. */
  readonly content: ReactNode
  /** The element it describes: it must take a `ref` and spread its props on a DOM element. */
  readonly children: ReactElement
  /** A key combination shown after the content (`Mod+Enter`). */
  readonly shortcut?: string | undefined
  readonly side?: "top" | "right" | "bottom" | "left"
  readonly align?: "start" | "center" | "end"
  readonly open?: boolean
  /** What it holds already names or describes its trigger: screen readers hear it once. */
  readonly said?: boolean | undefined
  readonly onOpenChange?: (open: boolean) => void
}

/**
 * A short hint on hover and keyboard focus. Never the only place of something essential (P2: a
 * disabled reason is in the text too) and never interactive.
 */
export const Tooltip = ({
  content,
  children,
  shortcut,
  side = "top",
  align = "center",
  open,
  onOpenChange,
  said = false,
}: TooltipProps) => {
  const shared = useContext(ProviderPresent)
  const empty = (content === null || content === undefined || content === "") && !shortcut
  // Empty, it keeps the same tree without its bubble: a reason that comes or goes must not replace
  // the button under the focus.
  const tooltip = (
    <RadixTooltip.Root
      {...(open === undefined ? {} : { open })}
      {...(onOpenChange === undefined ? {} : { onOpenChange })}
    >
      <RadixTooltip.Trigger asChild>
        <Target silent={said || empty}>{children}</Target>
      </RadixTooltip.Trigger>
      {empty ? null : (
        <RadixTooltip.Portal>
          <RadixTooltip.Content
            side={side}
            align={align}
            sideOffset={6}
            collisionPadding={8}
            className={cx(
              "z-[56] flex max-w-[280px] items-center gap-2 rounded-md px-2 py-1",
              "bg-tooltip text-caption text-tooltip-fg shadow-md select-none",
              "origin-(--radix-tooltip-content-transform-origin) data-[state=closed]:animate-pop-out",
              "data-[state=delayed-open]:animate-pop-in data-[state=instant-open]:animate-pop-in",
            )}
          >
            {content === null || content === undefined || content === "" ? null : (
              <span>{content}</span>
            )}
            {shortcut ? <KeyCombo keys={shortcut} variant="tooltip" /> : null}
          </RadixTooltip.Content>
        </RadixTooltip.Portal>
      )}
    </RadixTooltip.Root>
  )
  return shared ? (
    tooltip
  ) : (
    <RadixTooltip.Provider delayDuration={500} skipDelayDuration={300}>
      {tooltip}
    </RadixTooltip.Provider>
  )
}
