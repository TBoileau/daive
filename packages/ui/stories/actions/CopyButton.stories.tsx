import { expect, spyOn, waitFor } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { CopyButton, CopyChip } from "../../src/index.ts"

const meta = preview.meta({
  title: "Actions/CopyButton",
  component: CopyButton,
  args: { value: "team/api!42" },
  subcomponents: { CopyChip },
  // A browser without the focus refuses the clipboard: the stories write to a stand-in.
  beforeEach: () => {
    const write = spyOn(navigator.clipboard, "writeText").mockResolvedValue()
    return () => write.mockRestore()
  },
})

export const Default = meta.story({})

Default.test("copies, and says it did", async ({ canvas, args, userEvent }) => {
  // `userEvent` brings its own clipboard: the click goes through the page's.
  const write = spyOn(navigator.clipboard, "writeText").mockResolvedValue()
  await userEvent.click(canvas.getByRole("button"))
  await expect(write).toHaveBeenCalledWith(args.value)
  await waitFor(() => expect(canvas.getByRole("button")).toHaveAccessibleName(/Copied/))
})

/** A reference that copies itself. */
export const Chip = meta.story({
  render: () => <CopyChip value="feat/login-redirect" label="Copy the branch" />,
})
