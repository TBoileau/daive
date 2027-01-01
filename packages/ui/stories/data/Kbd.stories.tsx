import preview from "../../.storybook/preview.tsx"
import { Kbd, KeyCombo } from "../../src/index.ts"
import { Specimens } from "../support/Hold.tsx"

const meta = preview.meta({
  title: "Data display/Kbd",
  component: Kbd,
  subcomponents: { KeyCombo },
  args: { children: "K" },
})

export const Key = meta.story({})

/** `Mod` reads as ⌘ on a Mac and Ctrl elsewhere. */
export const Combos = meta.story({
  render: () => (
    <Specimens
      items={["Mod+K", "Mod+Shift+Enter", "Shift+?", "G N", "Escape"].map((keys) => [
        keys,
        <KeyCombo key={keys} keys={keys} />,
      ])}
    />
  ),
})
