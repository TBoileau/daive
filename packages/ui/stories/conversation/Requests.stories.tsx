import { expect, fn } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { Markdown } from "../../src/content/index.ts"
import { CodeBlock, PermissionRequest, PlanRequest, QuestionRequest } from "../../src/index.ts"
import { noControl } from "../support/args.ts"

const meta = preview.meta({
  title: "Conversation/Requests",
  component: PermissionRequest,
  tags: ["new"],
  args: {
    id: "1",
    title: "Run a command",
    reason: "The tests need the database as it is after the last migration.",
    children: <CodeBlock language="bash" code="pnpm db:reset && pnpm test" />,
    onAllow: fn(),
    always: { label: "Always allow pnpm", onAllow: fn() },
    onDeny: fn(),
  },
  argTypes: { children: noControl, always: noControl },
  decorators: [
    (Story) => (
      <div className="max-w-2xl">
        <Story />
      </div>
    ),
  ],
})

export const Permission = meta.story({})

Permission.test("allows it", async ({ canvas, args, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Allow" }))
  await expect(args.onAllow).toHaveBeenCalledOnce()
})

Permission.test("refuses with what to do instead", async ({ canvas, args, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: "Refuse" }))
  await userEvent.keyboard("Use the test database{Enter}")
  await expect(args.onDeny).toHaveBeenCalledWith("Use the test database")
})

export const PermissionFailed = meta.story({ args: { error: "The session has ended." } })
export const PermissionPending = meta.story({ args: { pending: true } })

const onAnswer = fn()

/** One answer, several, or another one. */
export const Questions = meta.story({
  render: () => (
    <QuestionRequest
      id="1"
      onAnswer={onAnswer}
      onSkip={fn()}
      questions={[
        {
          key: "store",
          header: "Storage",
          text: "Where do the sessions go?",
          options: [
            { value: "pg", label: "Postgres", description: "As everything else." },
            { value: "redis", label: "Redis", description: "Faster, one more thing to run." },
          ],
        },
        {
          key: "tests",
          text: "Which tests do I write?",
          many: true,
          options: [
            { value: "unit", label: "Unit" },
            { value: "browser", label: "In a browser" },
          ],
        },
      ]}
    />
  ),
})

Questions.test("answers once each has one", async ({ canvas, userEvent }) => {
  onAnswer.mockClear()
  await userEvent.click(canvas.getByRole("radio", { name: /Postgres/ }))
  await userEvent.click(canvas.getByRole("button", { name: "Answer" }))
  await expect(onAnswer).not.toHaveBeenCalled()
  await userEvent.click(canvas.getByRole("checkbox", { name: /Unit/ }))
  await userEvent.click(canvas.getByRole("checkbox", { name: /browser/ }))
  await userEvent.type(
    canvas.getByRole("textbox", { name: /sessions go.*Another answer/ }),
    "SQLite",
  )
  await userEvent.click(canvas.getByRole("button", { name: "Answer" }))
  await expect(onAnswer).toHaveBeenCalledWith({
    store: { picked: [], other: "SQLite" },
    tests: { picked: ["unit", "browser"], other: "" },
  })
})

const onRevise = fn()
const onApprove = fn()

export const Plan = meta.story({
  render: () => (
    <PlanRequest
      id="1"
      onRevise={onRevise}
      approvals={[
        { key: "ask", label: "Approve", onApprove },
        { key: "auto", label: "Approve, and do not ask for edits", onApprove: fn() },
      ]}
    >
      <Markdown
        source={
          "## Keep the query on the way back\n\n1. Read `next` in `redirect.ts`\n2. Refuse any address outside the app\n3. Test each case"
        }
      />
    </PlanRequest>
  ),
})

Plan.test("is approved, or sent back with words", async ({ canvas, userEvent }) => {
  onApprove.mockClear()
  onRevise.mockClear()
  await userEvent.click(canvas.getByRole("button", { name: "Ask for changes" }))
  await expect(onRevise).not.toHaveBeenCalled()
  await userEvent.type(canvas.getByRole("textbox"), "Start with the tests")
  await userEvent.click(canvas.getByRole("button", { name: "Ask for changes" }))
  await expect(onRevise).toHaveBeenCalledWith("Start with the tests")
  await userEvent.click(canvas.getByRole("button", { name: "Approve" }))
  await expect(onApprove).toHaveBeenCalledOnce()
})
