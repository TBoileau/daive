import {
  actionIconOf,
  BUTTON_COLOR_TINT,
  buttonColorOf,
  KindIcon,
  type LucideIcon,
} from "@daive/ui"

/** The icon someone gave to what runs, or that of its kind. */
export const RunnableIcon = ({
  icon,
  tint,
  fallback,
  label,
  size = 28,
}: {
  readonly icon: string | null
  readonly tint: string | null
  readonly fallback: LucideIcon
  /** What kind it is. */
  readonly label: string
  readonly size?: 20 | 28 | 36
}) => (
  <KindIcon
    icon={icon === null ? fallback : actionIconOf(icon)}
    tint={BUTTON_COLOR_TINT[buttonColorOf(tint)]}
    size={size}
    label={label}
  />
)
