import { copyIssues } from "@daive/ui/i18n"
import { renderToStaticMarkup } from "react-dom/server"
import { assert, describe, it } from "vitest"
import { App } from "./App.tsx"
import { CoreMessages } from "./messages.ts"

describe("the app", () => {
  it("opens on the home page, lit in the navigation", () => {
    const html = renderToStaticMarkup(<App path="/" />)
    assert.match(html, /<h1[^>]*>Nothing waits for you<\/h1>/)
    assert.match(html, /<a href="\/" aria-current="page"/)
  })

  it("says so when there is no page at the address", () => {
    const html = renderToStaticMarkup(<App path="/nope" />)
    assert.match(html, /<h1[^>]*>Page not found<\/h1>/)
    assert.notInclude(html, "aria-current")
  })

  it("keeps to the writing rules", () => {
    assert.deepStrictEqual(copyIssues(CoreMessages), [])
  })
})
