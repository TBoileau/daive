import { GitPullRequest } from "lucide-react"
import { useState } from "react"
import { expect, fn } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { Markdown } from "../../src/content/index.ts"
import {
  CodeBlock,
  DataList,
  EmptyState,
  PermissionRequest,
  QuestionRequest,
  RequestInFull,
  TemplateFrame,
} from "../../src/index.ts"
import { noControl } from "../support/args.ts"

const context = (
  <TemplateFrame
    title="shop#41 Keep the discount"
    icon={GitPullRequest}
    href="#pull"
    errorTitle="It could not be read"
    state={{ _tag: "Ready", value: null }}
  >
    {() => (
      <DataList
        items={[
          { key: "Checks", value: "12 of 12 passed" },
          { key: "Changes", value: "+12 -2" },
        ]}
      />
    )}
  </TemplateFrame>
)

const meta = preview.meta({
  title: "Follow/RequestInFull",
  component: RequestInFull,
  tags: ["new"],
  args: {
    id: "1",
    from: { label: "Review shop#41", href: "#session" },
    time: "3 minutes ago",
    why: "It is hard to undo: others read it.",
    outside: true,
    context,
    after: 2,
    onLater: fn(),
    children: (
      <PermissionRequest id="1" title="Post this review" onAllow={fn()} onDeny={fn()}>
        <div className="rounded-xl border border-subtle bg-surface px-4 py-3">
          <Markdown source="The discount is **checked twice**. I would keep the check in `readCart` only." />
        </div>
      </PermissionRequest>
    ),
  },
  argTypes: { context: noControl, children: noControl },
})

export const Default = meta.story({})
Default.test("goes behind the others", async ({ canvas, args, userEvent }) => {
  await expect(canvas.getByRole("status")).toHaveTextContent("2 more after it")
  await userEvent.click(canvas.getByRole("button", { name: "Later" }))
  await expect(args.onLater).toHaveBeenCalledOnce()
})

/** Nothing comes after it: there is nothing to put it behind. */
export const Last = meta.story({
  args: {
    after: 0,
    outside: false,
    context: undefined,
    why: undefined,
    children: (
      <QuestionRequest
        id="1"
        onAnswer={fn()}
        questions={[
          {
            key: "where",
            text: "Where does the discount go?",
            options: [
              { value: "cart", label: "With the cart", description: "One read, one write." },
              { value: "order", label: "With the order", description: "The cart stays as it is." },
            ],
          },
        ]}
      />
    ),
  },
})
Last.test("has nothing to go behind", async ({ canvas }) => {
  await expect(canvas.queryByRole("button", { name: "Later" })).toBeNull()
})

const OneByOne = () => {
  const all = ["pnpm db:reset", "pnpm test", "git push"]
  const [at, setAt] = useState(0)
  const command = all[at]
  return command === undefined ? (
    <EmptyState title="Nothing waits for me" />
  ) : (
    <RequestInFull id={command} from={{ label: "Fix the cart" }} after={all.length - at - 1}>
      <PermissionRequest
        id={command}
        title="Run a command"
        onAllow={() => setAt(at + 1)}
        onDeny={() => setAt(at + 1)}
      >
        <CodeBlock language="bash" code={command} />
      </PermissionRequest>
    </RequestInFull>
  )
}

/** Answered, it gives way to the next one, and hands it the focus. */
export const OneAfterTheOther = meta.story({ render: () => <OneByOne /> })
OneAfterTheOther.test("hands the focus to the next one", async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Allow" }))
  await expect(canvas.getByText("1 more after it")).toBeVisible()
  const focused = document.activeElement
  await expect(canvas.getByRole("region", { name: /Fix the cart/ })).toContainElement(
    focused as HTMLElement,
  )
})

export const Narrow = meta.story({
  decorators: [
    (Story) => (
      <div className="w-80">
        <Story />
      </div>
    ),
  ],
})
