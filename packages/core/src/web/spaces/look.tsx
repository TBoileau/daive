import {
  actionIconOf,
  BUTTON_COLOR_TINT,
  buttonColorOf,
  KindIcon,
  StatusBadge,
  type Tone,
} from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import type { LucideIcon } from "@daive/ui/types"
import { Hand, Loader, Moon } from "lucide-react"
import type { Space, SpaceActivity } from "../../shared/spaces.ts"
import { SpacesMessages } from "../../shared/spacesMessages.ts"

const LOOKS: Readonly<
  Record<
    Exclude<SpaceActivity, "quiet">,
    {
      readonly tone: Tone
      readonly icon: LucideIcon
      readonly label: `is_${Exclude<SpaceActivity, "quiet">}`
    }
  >
> = {
  working: { tone: "working", icon: Loader, label: "is_working" },
  waiting: { tone: "waiting", icon: Hand, label: "is_waiting" },
  standby: { tone: "neutral", icon: Moon, label: "is_standby" },
}

/** What its orchestrator is at. Nothing, when there is nothing to say. */
export const ActivityBadge = ({ activity }: { readonly activity: SpaceActivity }) => {
  const t = useT(SpacesMessages)
  if (activity === "quiet") return null
  const { tone, icon, label } = LOOKS[activity]
  return <StatusBadge tone={tone} icon={icon} label={t(label)} />
}

/** A space by its icon and its color, as its button has them. */
export const SpaceIcon = ({
  space: { icon, color },
  size = 36,
}: {
  readonly space: Pick<Space, "icon" | "color">
  readonly size?: 24 | 36
}) => (
  <KindIcon icon={actionIconOf(icon)} tint={BUTTON_COLOR_TINT[buttonColorOf(color)]} size={size} />
)
