import { expect, fn } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { Banner, Button, InlineNotice } from "../../src/index.ts"
import { iconArg } from "../support/args.ts"

const meta = preview.meta({
  title: "Feedback/Banner",
  component: Banner,
  subcomponents: { InlineNotice },
  args: { tone: "info", children: "A new version is ready." },
  argTypes: { icon: iconArg },
})

export const Info = meta.story({})
export const Dismissible = meta.story({
  args: { tone: "waiting", children: "Three answers are awaited.", onDismiss: fn() },
})

Dismissible.test("is dismissed", async ({ canvas, args, userEvent }) => {
  await userEvent.click(canvas.getByRole("button"))
  await expect(args.onDismiss).toHaveBeenCalledOnce()
})

export const WithAction = meta.story({
  args: {
    tone: "danger",
    children: "The connection is lost.",
    actions: <Button size="sm">Try again</Button>,
  },
})
export const Tones = meta.story({
  render: () => (
    <div className="flex flex-col gap-2">
      {(["neutral", "info", "working", "waiting", "warning", "success", "danger"] as const).map(
        (tone) => (
          <Banner key={tone} tone={tone}>
            {`A banner in ${tone}`}
          </Banner>
        ),
      )}
    </div>
  ),
})
export const PageWide = meta.story({
  args: { variant: "page", tone: "working", children: "Updating: the page comes back by itself." },
})
/** Smaller, inside a form or a card. */
export const Inline = meta.story({
  render: () => (
    <div className="flex flex-col gap-2">
      <InlineNotice action={{ label: "Renew it", onClick: () => {} }}>
        The token expires in 3 days.
      </InlineNotice>
      <InlineNotice tone="danger">Nobody can reach this address.</InlineNotice>
      <InlineNotice tone="waiting">It waits for an approval.</InlineNotice>
    </div>
  ),
})
