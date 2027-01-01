/** The names that always lead to the latest of each. */
export const MODELS = [
  { value: "opus", label: "Opus" },
  { value: "sonnet", label: "Sonnet" },
  { value: "haiku", label: "Haiku" },
] as const

/** As the options of a setting: their names are in no language. */
export const MODEL_OPTIONS = MODELS.map(({ value, label }) => ({
  value,
  label: { literal: label },
}))
