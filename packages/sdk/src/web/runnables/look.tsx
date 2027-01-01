import {
  actionIconOf,
  BUTTON_COLOR_TINT,
  Button,
  buttonColorOf,
  KindIcon,
  type LucideIcon,
} from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { Play } from "lucide-react"
import { RemoveButton } from "../RemoveButton.tsx"
import { RunnableMessages } from "./messages.ts"
import type { RunnableEditor, Written } from "./useRunnableEditor.tsx"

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

/** What is done with one from its own page, besides saving it. */
export const RunnableActions = <A extends Written>({
  editor: { saved, remove, start, startDisabledReason },
}: {
  readonly editor: RunnableEditor<A>
}) => {
  const t = useT(RunnableMessages)
  return saved === null ? null : (
    <>
      <RemoveButton
        label={t("remove")}
        title={t("removeTitle", { name: saved.name })}
        body={t("removeBody")}
        confirmLabel={t("remove")}
        onRemove={remove}
      />
      <Button icon={Play} disabledReason={startDisabledReason} onClick={start}>
        {t("run")}
      </Button>
    </>
  )
}
