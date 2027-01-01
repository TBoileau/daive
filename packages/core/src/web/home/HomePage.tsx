import { Aurora, BrandMark } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { CoreMessages } from "../../shared/messages.ts"

/** What waits for me. Nothing can bring anything here yet, so nothing does. */
export const HomePage = () => {
  const t = useT(CoreMessages)
  return (
    <Aurora className="flex min-h-full flex-col items-center justify-center gap-3 px-6 py-16 text-center">
      <BrandMark size="lg" />
      <h1 className="text-display-lg">{t("nothingWaits")}</h1>
      <p className="text-body text-secondary">{t("nothingWaitsHint")}</p>
    </Aurora>
  )
}
