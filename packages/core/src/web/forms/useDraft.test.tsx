// @vitest-environment happy-dom

import { useDraft } from "@daive/sdk/web"
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, assert, beforeEach, describe, it, vi } from "vitest"
import type { ClaudeSettingsDocument } from "../../shared/claudeSettings.ts"

const model = (document: ClaudeSettingsDocument) => String(document.model)

let draft: ReturnType<typeof useDraft<string, ClaudeSettingsDocument>>
const Probe = ({ document }: { readonly document: ClaudeSettingsDocument }) => {
  draft = useDraft(model(document), document, (a, b) => a === b)
  return null
}

let root: ReturnType<typeof createRoot>
const show = (document: ClaudeSettingsDocument) =>
  act(() => root.render(<Probe document={document} />))

describe("a draft of the file", () => {
  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
    root = createRoot(document.createElement("div"))
  })
  afterEach(() => {
    act(() => root.unmount())
    vi.unstubAllGlobals()
  })

  it("follows the file until I change it, then keeps the document it was made on", () => {
    const first = { model: "opus" }
    show({ model: "haiku" })
    show(first)
    assert.deepInclude(draft, { value: "opus", dirty: false })
    act(() => draft.change("mine"))
    show({ model: "sonnet" })
    assert.deepInclude(draft, { value: "mine", dirty: true })
    assert.strictEqual(draft.on, first)
    act(() => draft.discard())
    assert.deepInclude(draft, { value: "sonnet", dirty: false })
  })

  it("gives way to what the file holds once it is saved, even written otherwise", () => {
    show({ model: "opus" })
    act(() => draft.change(" mine "))
    act(() => draft.settle(" mine "))
    assert.deepInclude(draft, { value: " mine ", dirty: false })
    show({ model: "mine" })
    assert.deepInclude(draft, { value: "mine", dirty: false })
  })

  it("keeps what I typed while it was saving", () => {
    show({ model: "opus" })
    act(() => draft.change("one"))
    act(() => draft.change("two"))
    act(() => draft.settle("one"))
    const saved = { model: "one" }
    show(saved)
    assert.deepInclude(draft, { value: "two", dirty: true })
    // The change of someone else would be refused, not mine.
    assert.strictEqual(draft.on, saved)
  })
})
