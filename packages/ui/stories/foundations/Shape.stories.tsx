import preview from "../../.storybook/preview.tsx"

const meta = preview.meta({
  title: "Foundations/Shape",
  parameters: { controls: { disable: true } },
})

/** The larger the box, the rounder: a card holds fields that hold chips. */
export const Radius = meta.story({
  render: () => (
    <div className="flex flex-wrap gap-6">
      {[
        ["rounded-sm", "A mark"],
        ["rounded-md", "A chip"],
        ["rounded-lg", "A control"],
        ["rounded-xl", "A card"],
        ["rounded-2xl", "A dialog"],
        ["rounded-full", "A count, a face"],
      ].map(([name = "", use]) => (
        <div key={name} className="flex flex-col items-center gap-2">
          <div className={`size-20 border border-strong bg-raised ${name}`} />
          <span className="font-mono text-mono-sm text-primary">{name}</span>
          <span className="text-caption text-secondary">{use}</span>
        </div>
      ))}
    </div>
  ),
})
/** How far from the page it is. */
export const Elevation = meta.story({
  render: () => (
    <div className="flex flex-wrap gap-8 p-4">
      {[
        ["shadow-xs", "A control"],
        ["shadow-sm", "A card"],
        ["shadow-md", "What one lifts"],
        ["shadow-lg", "A menu, a dialog"],
        ["shadow-primary", "The main action"],
      ].map(([name = "", use]) => (
        <div key={name} className="flex flex-col items-center gap-3">
          <div className={`size-24 rounded-xl bg-raised ${name}`} />
          <span className="font-mono text-mono-sm text-primary">{name}</span>
          <span className="text-caption text-secondary">{use}</span>
        </div>
      ))}
    </div>
  ),
})
