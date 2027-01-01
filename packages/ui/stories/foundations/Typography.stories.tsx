import preview from "../../.storybook/preview.tsx"

const SCALE = [
  ["text-display-lg", "30 / 36", "The name of an app"],
  ["text-display", "24 / 32", "A page's title"],
  ["text-display-sm", "20 / 28", "A detail's title"],
  ["text-title", "16 / 24", "A section's title"],
  ["text-heading", "14 / 20", "A card's title"],
  ["text-body", "14 / 20", "What one reads in the interface"],
  ["text-body-prose", "14 / 22", "What one reads for long"],
  ["text-small", "12 / 16", "What helps, under a title"],
  ["text-caption", "11 / 16", "A count, a unit"],
] as const

const meta = preview.meta({
  title: "Foundations/Typography",
  parameters: { controls: { disable: true } },
})

/** The system's fonts: nothing to load, at home on every computer. */
export const Scale = meta.story({
  render: () => (
    <ul className="flex flex-col divide-y divide-subtle">
      {SCALE.map(([name, size, use]) => (
        <li
          key={name}
          className="grid items-baseline gap-x-6 gap-y-1 py-3 sm:grid-cols-[12rem_1fr]"
        >
          <span className="font-mono text-mono-sm text-secondary">{`${name} · ${size}`}</span>
          <span className={name}>{use}</span>
        </li>
      ))}
      <li className="grid items-baseline gap-x-6 gap-y-1 py-3 sm:grid-cols-[12rem_1fr]">
        <span className="font-mono text-mono-sm text-secondary">font-mono text-mono · 12 / 20</span>
        <span className="font-mono text-mono">const next = safe(target)</span>
      </li>
    </ul>
  ),
})
