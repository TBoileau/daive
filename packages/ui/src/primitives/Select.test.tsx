// @vitest-environment happy-dom
import { act } from "react"
import { afterEach, describe, expect, it } from "vitest"
import { cleanup, render } from "../internal/testRender.tsx"
import { Select } from "./Select.tsx"

afterEach(cleanup)

const press = async (trigger: Element, init: KeyboardEventInit) => {
  const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init })
  await act(async () => {
    trigger.dispatchEvent(event)
  })
  return { handled: event.defaultPrevented, open: trigger.getAttribute("aria-expanded") === "true" }
}

describe("Select", () => {
  it("shows its placeholder again once nothing is chosen", async () => {
    const shown = (value: "a" | null) => (
      <Select
        value={value}
        onChange={() => {}}
        placeholder="Pick one"
        options={[{ value: "a", label: "A" }]}
      />
    )
    const { container, rerender } = await render(shown("a"))
    expect(container.textContent).not.toContain("Pick one")
    await rerender(shown(null))
    expect(container.textContent).toContain("Pick one")
  })

  it("leaves Mod+Enter to the page, and opens on Enter", async () => {
    const { container } = await render(
      <Select value="a" onChange={() => {}} options={[{ value: "a", label: "A" }]} />,
    )
    const trigger = container.querySelector('[role="combobox"]')
    if (trigger === null) throw new Error("no trigger")
    expect(await press(trigger, { key: "Enter", metaKey: true })).toEqual({
      handled: false,
      open: false,
    })
    expect(await press(trigger, { key: "Enter", ctrlKey: true })).toEqual({
      handled: false,
      open: false,
    })
    expect(await press(trigger, { key: "Enter" })).toEqual({ handled: true, open: true })
  })
})
