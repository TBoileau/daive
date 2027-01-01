import { ChevronDown } from "lucide-react"
import { cx } from "../internal/cx.ts"
import { useT } from "../internal/i18n.tsx"
import { ComponentsMessages } from "../messages.ts"
import { Menu, type MenuEntry } from "../overlay/Menu.tsx"
import { Button, type ButtonProps } from "./Button.tsx"
import { IconButton } from "./IconButton.tsx"

export interface SplitButtonProps extends Omit<ButtonProps, "variant" | "href" | "fill" | "ref"> {
  readonly variant?: "primary" | "secondary" | undefined
  /** The other ways to do it. */
  readonly items: ReadonlyArray<MenuEntry>
  /** Names the arrow (default: "More actions"). */
  readonly menuLabel?: string | undefined
}

/** The usual action, and behind an arrow its variants: "Merge", then "Squash and merge". */
export const SplitButton = ({
  variant = "secondary",
  items,
  menuLabel,
  size = "md",
  className,
  ...props
}: SplitButtonProps) => {
  const t = useT(ComponentsMessages)
  return (
    <span className={cx("inline-flex items-stretch", className)}>
      <Button
        {...props}
        variant={variant}
        size={size}
        className="rounded-r-none! focus-visible:z-10"
      />
      <Menu
        align="end"
        items={items}
        trigger={
          <IconButton
            icon={ChevronDown}
            label={menuLabel ?? t("moreActions")}
            variant={variant}
            size={size}
            disabled={props.disabled || props.pending}
            disabledReason={props.disabledReason}
            className={cx(
              "w-7! rounded-l-none! focus-visible:z-10",
              variant === "primary" ? "border-l! border-l-primary-fg/25!" : "-ml-px",
            )}
          />
        }
      />
    </span>
  )
}
