// @vitest-environment happy-dom
import { copyIssues } from "@daive/ui/i18n"
import { renderToStaticMarkup } from "react-dom/server"
import { assert, describe, it, vi } from "vitest"
import { CoreMessages } from "../shared/messages.ts"
import notes from "../testing/notes/web.tsx"
import { App } from "./App.tsx"

// No server here: what the pages ask stays asked.
vi.stubGlobal("fetch", () => new Promise(() => {}))

const at = (path: string) => {
  history.replaceState(null, "", path)
  return renderToStaticMarkup(<App plugins={[notes]} />)
}

describe("the app", () => {
  it("opens on the home page, lit in the navigation", () => {
    const html = at("/")
    assert.match(html, /<h1[^>]*>Nothing waits for you<\/h1>/)
    assert.match(html, /<a href="\/" aria-current="page"/)
  })

  it("shows the pages of a plugin under its address, and its entry in the navigation", () => {
    assert.include(at("/notes"), "<h1>All the notes</h1>")
    const html = at("/notes/7")
    assert.match(html, /<h1[^>]*>Note 7<\/h1>/)
    assert.match(html, /<a href="\/notes" aria-current="page"/)
  })

  it("says so when there is no page at the address", () => {
    const html = at("/nope")
    assert.match(html, /<h1[^>]*>Page not found<\/h1>/)
    assert.notInclude(html, "aria-current")
  })

  it("keeps to the writing rules", () => {
    assert.deepStrictEqual(copyIssues(CoreMessages), [])
  })
})
