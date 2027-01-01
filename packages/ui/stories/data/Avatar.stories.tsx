import { expect } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { Avatar, AvatarStack } from "../../src/index.ts"
import { Specimens } from "../support/Hold.tsx"

const meta = preview.meta({
  title: "Data display/Avatar",
  component: Avatar,
  subcomponents: { AvatarStack },
  args: { name: "Ana Lopez", size: "xl", labelled: true },
})

/** Initials, in a color drawn from the name: the same person, the same color. */
export const Initials = meta.story({})
export const Picture = meta.story({
  args: {
    src: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 8 8'%3E%3Cpath fill='%237c3aed' d='M0 0h8v8H0z'/%3E%3Ccircle cx='4' cy='3' r='1.6' fill='%23fff'/%3E%3Cpath d='M1 8a3 3 0 0 1 6 0z' fill='%23fff'/%3E%3C/svg%3E",
  },
})
/** The picture does not load: the initials are back. */
export const BrokenPicture = meta.story({ args: { src: "data:image/png;base64,none" } })

BrokenPicture.test("falls back to the initials", async ({ canvas }) => {
  await expect(await canvas.findByText("AL")).toBeVisible()
})

export const Sizes = meta.story({
  render: () => (
    <Specimens
      items={(["sm", "md", "lg", "xl"] as const).map((size) => [
        size,
        <Avatar key={size} name="Bob Martin" size={size} />,
      ])}
    />
  ),
})
export const Stack = meta.story({
  render: () => (
    <AvatarStack
      people={[
        { name: "Ana Lopez", mark: "approved" },
        { name: "Bob Martin", mark: "changes" },
        { name: "Camille Durand" },
        { name: "Dan Brown" },
        { name: "Eve Moreau" },
        { name: "Farid Ali" },
      ]}
    />
  ),
})
