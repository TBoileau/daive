import preview from "../../.storybook/preview.tsx"

const Swatch = ({ name, note }: { readonly name: string; readonly note?: string }) => (
  <div className="flex items-center gap-3">
    <span
      className="size-10 shrink-0 rounded-lg ring-1 ring-strong ring-inset"
      style={{ background: `var(--color-${name})` }}
    />
    <span className="flex min-w-0 flex-col">
      <span className="truncate font-mono text-mono text-primary">{name}</span>
      {note === undefined ? null : <span className="text-caption text-secondary">{note}</span>}
    </span>
  </div>
)

const Swatches = ({ of }: { readonly of: ReadonlyArray<readonly [string, string?]> }) => (
  <div className="grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-4">
    {of.map(([name, note]) => (
      <Swatch key={name} name={name} {...(note === undefined ? {} : { note })} />
    ))}
  </div>
)

const meta = preview.meta({
  title: "Foundations/Colors",
  parameters: { controls: { disable: true } },
})

/** Named by what they are for. A component never names a palette's shade. */
export const Surfaces = meta.story({
  render: () => (
    <Swatches
      of={[
        ["canvas", "Behind everything"],
        ["surface", "The page"],
        ["raised", "A card on the page"],
        ["overlay", "A menu, a dialog"],
        ["sunken", "Code, a quiet zone"],
        ["hover", "Under the pointer"],
        ["selected", "What is picked"],
        ["field", "What one types in"],
      ]}
    />
  ),
})
export const Text = meta.story({
  render: () => (
    <div className="flex flex-col gap-2 text-title">
      <p className="text-primary">Primary: what one reads</p>
      <p className="text-secondary">Secondary: what helps</p>
      <p className="text-tertiary">Tertiary: what can be skipped</p>
      <p className="text-accent">Accent: where one is</p>
      <p className="text-link underline">Link: where one can go</p>
    </div>
  ),
})
/** Each in four: text on soft, its soft ground, its line, its dot. */
export const Tones = meta.story({
  render: () => (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-3">
      {(
        [
          ["neutral", "Nothing to say"],
          ["working", "It works on it"],
          ["waiting", "It waits for me"],
          ["warning", "Be careful"],
          ["success", "It went well"],
          ["danger", "It failed"],
          ["info", "Good to know"],
        ] as const
      ).map(([tone, meaning]) => (
        <div
          key={tone}
          className="flex items-center gap-3 rounded-xl border p-3"
          style={{
            background: `var(--color-${tone}-soft)`,
            borderColor: `var(--color-${tone}-line)`,
            color: `var(--color-${tone})`,
          }}
        >
          <span
            className="size-2.5 rounded-full"
            style={{ background: `var(--color-${tone}-dot)` }}
          />
          <span className="flex flex-col">
            <span className="text-heading">{tone}</span>
            <span className="text-small">{meaning}</span>
          </span>
        </div>
      ))}
    </div>
  ),
})
/** What kind of thing it is: never a state. */
export const Tints = meta.story({
  render: () => (
    <div className="flex flex-wrap gap-3">
      {[
        "violet",
        "indigo",
        "blue",
        "sky",
        "teal",
        "emerald",
        "amber",
        "orange",
        "red",
        "rose",
        "pink",
        "fuchsia",
        "zinc",
      ].map((tint) => (
        <span
          key={tint}
          className="rounded-lg px-3 py-2 text-small font-medium ring-1 ring-inset"
          style={{
            background: `var(--color-tint-${tint})`,
            color: `var(--color-tint-${tint}-fg)`,
            ["--tw-ring-color" as string]: `var(--color-tint-${tint}-line)`,
          }}
        >
          {tint}
        </span>
      ))}
    </div>
  ),
})
export const Charts = meta.story({
  render: () => (
    <Swatches of={[["chart-1"], ["chart-2"], ["chart-3"], ["chart-4"], ["chart-5"], ["chart-6"]]} />
  ),
})
