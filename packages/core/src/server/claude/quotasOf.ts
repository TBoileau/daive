import type { SDKControlGetUsageResponse } from "@anthropic-ai/claude-agent-sdk"
import type { QuotaWindow } from "../../shared/quotas.ts"

type Measured = { readonly utilization: number | null; readonly resets_at: string | null }

/** The limits Claude Code measured: the session's, the week's, then each model's week. */
export const quotasOf = (
  usage: Pick<SDKControlGetUsageResponse, "rate_limits" | "rate_limits_available">,
): ReadonlyArray<QuotaWindow> => {
  const limits = usage.rate_limits
  if (!usage.rate_limits_available || limits === null) return []
  const window = (
    kind: QuotaWindow["kind"],
    model: string | null,
    measured: Measured | null | undefined,
  ): ReadonlyArray<QuotaWindow> => {
    if (!measured || measured.utilization === null) return []
    const resetsAt = Date.parse(measured.resets_at ?? "")
    return [
      {
        kind,
        model,
        used: measured.utilization,
        resetsAt: Number.isNaN(resetsAt) ? null : resetsAt,
      },
    ]
  }
  const models = limits.model_scoped ?? []
  const listed = (model: string) => models.some((one) => one.display_name === model)
  return [
    ...window("session", null, limits.five_hour),
    ...window("week", null, limits.seven_day),
    ...models.flatMap((one) => window("model", one.display_name, one)),
    ...(listed("Opus") ? [] : window("model", "Opus", limits.seven_day_opus)),
    ...(listed("Sonnet") ? [] : window("model", "Sonnet", limits.seven_day_sonnet)),
  ]
}
