import { useState } from "react"
import { expect, fn } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { Button, ErrorBoundary } from "../../src/index.ts"

const Fragile = ({ broken }: { readonly broken: boolean }) => {
  if (broken) throw new Error("The widget has no data")
  return <p className="text-body">It works.</p>
}

const meta = preview.meta({
  title: "Layout/ErrorBoundary",
  component: ErrorBoundary,
  tags: ["new"],
  args: { onError: fn(), children: null },
  parameters: { controls: { exclude: ["children", "fallback"] } },
  render: function Render(args) {
    const [broken, setBroken] = useState(true)
    return (
      <div className="flex flex-col items-start gap-4">
        <Button onClick={() => setBroken(false)}>Repair it</Button>
        <ErrorBoundary {...args} resetKeys={[broken]}>
          <Fragile broken={broken} />
        </ErrorBoundary>
      </div>
    )
  },
})

/** A part that fails says so in its place; the rest of the page stays. */
export const Default = meta.story({})

Default.test("comes back once repaired", async ({ canvas, args, userEvent }) => {
  await expect(args.onError).toHaveBeenCalled()
  await userEvent.click(canvas.getByRole("button", { name: "Repair it" }))
  await expect(canvas.getByText("It works.")).toBeVisible()
})

export const OwnFallback = meta.story({
  args: {
    fallback: (_error, retry) => (
      <p className="text-body">
        This tile failed.{" "}
        <Button variant="link" onClick={retry}>
          Try again
        </Button>
      </p>
    ),
  },
})

/** Nothing in its place is a choice too. */
export const NothingInstead = meta.story({
  args: { fallback: () => null },
})

NothingInstead.test("shows nothing", async ({ canvas }) => {
  await expect(canvas.queryByText(/has no data/)).toBeNull()
  await expect(canvas.queryByRole("alert")).toBeNull()
})
