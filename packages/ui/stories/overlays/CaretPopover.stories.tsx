import { useRef, useState } from "react"
import { expect, screen, waitFor } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import { CaretPopover, Textarea } from "../../src/index.ts"

const meta = preview.meta({
  title: "Overlays/CaretPopover",
  component: CaretPopover,
  parameters: { controls: { disable: true } },
  args: { open: false, onClose: () => {}, field: { current: null }, position: 0, children: null },
  render: function Render() {
    const field = useRef<HTMLTextAreaElement | null>(null)
    const [text, setText] = useState("")
    const open = /@\w*$/.test(text)
    return (
      <div className="min-h-48 max-w-md">
        <Textarea
          ref={field}
          aria-label="Message"
          placeholder="Type @ to name someone"
          rows={3}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <CaretPopover
          open={open}
          onClose={() => setText(text.replace(/@\w*$/, ""))}
          field={field}
          position={text.lastIndexOf("@")}
          aria-label="People"
          className="w-48 p-2"
        >
          <p className="text-small text-secondary">Ana, Bob, Camille</p>
        </CaretPopover>
      </div>
    )
  },
})

/** Opens under the caret, in the middle of a text. */
export const Default = meta.story({
  play: async ({ canvas, userEvent }) => {
    await userEvent.type(canvas.getByRole("textbox"), "Ask @")
    await waitFor(() => expect(screen.getByText("Ana, Bob, Camille")).toBeVisible())
  },
})
