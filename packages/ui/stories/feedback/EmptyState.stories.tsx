import { BookOpen, CircleCheck, MessagesSquare, Plus } from "lucide-react"
import { expect, fn } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { Button, Card, EmptyState, ErrorState, PageNotFound } from "../../src/index.ts"
import { iconArg } from "../support/args.ts"
import { SAMPLE_ERROR } from "../support/samples.ts"

const retry = fn()

const meta = preview.meta({
  title: "Feedback/EmptyState",
  component: EmptyState,
  subcomponents: { ErrorState, PageNotFound },
  args: {
    icon: MessagesSquare,
    title: "No conversation yet",
    description: "The ones started from here or elsewhere show up in this list.",
  },
  argTypes: { icon: iconArg },
  beforeEach: () => {
    retry.mockClear()
  },
})

export const Section = meta.story({
  args: {
    primary: (
      <Button variant="primary" icon={Plus}>
        New conversation
      </Button>
    ),
  },
})
/** The first thing seen of an app with nothing in it. */
export const Hero = meta.story({
  args: {
    size: "hero",
    primary: (
      <Button variant="primary" size="lg" icon={Plus}>
        New conversation
      </Button>
    ),
    secondary: (
      <Button variant="ghost" size="lg" icon={BookOpen}>
        Read the docs
      </Button>
    ),
  },
})
export const Inline = meta.story({
  args: {
    size: "inline",
    icon: CircleCheck,
    title: "Nothing waits for me",
    description: undefined,
  },
})
export const Failure = meta.story({
  render: () => (
    <Card padding="none">
      <ErrorState
        title="The list did not load"
        message="The server does not answer."
        detail={SAMPLE_ERROR}
        onRetry={retry}
      />
    </Card>
  ),
})

Failure.test("tries again, and shows the details on demand", async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: /again|retry/i }))
  await expect(retry).toHaveBeenCalledOnce()
  await userEvent.click(canvas.getByText(/detail/i))
  await expect(canvas.getByText(/ECONNREFUSED/)).toBeVisible()
})

export const NotFound = meta.story({
  render: () => (
    <PageNotFound
      title="This page does not exist"
      description="It was deleted, or its address is wrong."
      breadcrumb={[{ label: "Runs", href: "#runs" }]}
      back={{ label: "Back to the runs", href: "#runs" }}
    />
  ),
})
