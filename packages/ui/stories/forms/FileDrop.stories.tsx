import { expect, fn } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { FileDrop } from "../../src/index.ts"
import { Hold } from "../support/Hold.tsx"

const meta = preview.meta({
  title: "Forms/FileDrop",
  component: FileDrop,
  tags: ["new"],
  args: {
    "aria-label": "Attachments",
    files: [] as ReadonlyArray<File>,
    onChange: fn(),
    accept: "image/*,.pdf",
    multiple: true,
    maxSize: 1_000_000,
    hint: "Images or PDF, up to 1 MB.",
  },
  render: (args) => (
    <div className="max-w-lg">
      <Hold initial={args.files}>
        {(files, set) => (
          <FileDrop
            {...args}
            files={files}
            onChange={(next) => {
              set(next)
              args.onChange(next)
            }}
          />
        )}
      </Hold>
    </div>
  ),
})

export const Empty = meta.story({})

Empty.test("takes what fits", async ({ canvasElement, canvas, args, userEvent }) => {
  const input = canvasElement.querySelector<HTMLInputElement>('input[type="file"]')
  if (input === null) throw new Error("no input")
  await userEvent.upload(input, new File(["x"], "mockup.png", { type: "image/png" }))
  await expect(args.onChange).toHaveBeenCalledOnce()
  await expect(canvas.getByText("mockup.png")).toBeVisible()
})

export const WithFiles = meta.story({
  args: {
    files: [
      new File(["x".repeat(48_000)], "mockup.png", { type: "image/png" }),
      new File(["x".repeat(4_000)], "a-rather-long-name-for-a-specification.pdf", {
        type: "application/pdf",
      }),
    ],
  },
})
export const Disabled = meta.story({ args: { disabled: true } })

WithFiles.test("keeps the focus in the list, then on the zone", async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: /Remove mockup/ }))
  const last = canvas.getByRole("button", { name: /Remove a-rather/ })
  await expect(last).toHaveFocus()
  await userEvent.click(last)
  await expect(canvas.getByRole("button", { name: /Attachments/ })).toHaveFocus()
})

export const DisabledWithFiles = meta.story({ args: { ...WithFiles.input.args, disabled: true } })

DisabledWithFiles.test("keeps its files", async ({ canvas }) => {
  for (const button of canvas.getAllByRole("button")) await expect(button).toBeDisabled()
})
