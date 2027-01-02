// @vitest-environment happy-dom
import { copyIssues } from "@daive/ui/i18n"
import { renderToStaticMarkup } from "react-dom/server"
import { assert, describe, it, vi } from "vitest"
import { AutomationsMessages } from "../shared/automationsMessages.ts"
import { DataMessages } from "../shared/dataMessages.ts"
import { CoreMessages } from "../shared/messages.ts"
import { SessionsMessages } from "../shared/sessionsMessages.ts"
import { SpacesMessages } from "../shared/spacesMessages.ts"
import { ToolMessages } from "../shared/tools.ts"
import { WorkMessages } from "../shared/workMessages.ts"
import notes from "../testing/notes/web.tsx"
import { App } from "./App.tsx"
import { ClaudeMessages } from "./settings/claude/messages.ts"

// No server here: what the pages ask stays asked.
vi.stubGlobal("fetch", () => new Promise(() => {}))

const at = (path: string) => {
  history.replaceState(null, "", path)
  return renderToStaticMarkup(<App plugins={[notes]} />)
}

describe("the app", () => {
  it("opens on the home page, lit in the navigation", () => {
    assert.match(at("/"), /<a href="\/home" aria-current="page"/)
  })

  it("shows the pages of a plugin under its address, and its entry in the navigation", () => {
    assert.include(at("/notes"), "<h1>All the notes</h1>")
    const html = at("/notes/7")
    assert.match(html, /<h1[^>]*>Note 7<\/h1>/)
    assert.match(html, /<a href="\/notes" aria-current="page"/)
  })

  it("has a menu of Settings, its page lit, and keeps the plugins out of the navigation", () => {
    for (const [path, title] of [
      ["/settings", "General"],
      ["/settings/claude/hooks", "Claude Code"],
      ["/settings/permissions", "Permissions"],
      ["/settings/sessions", "Sessions"],
      ["/settings/workspaces", "Workspaces"],
      ["/settings/automations", "Agents and scripts"],
      ["/settings/limits", "Limits of my plan"],
    ] as const) {
      const html = at(path)
      assert.match(html, new RegExp(`<h2[^>]*>${title}</h2>`))
      assert.match(html, /<nav aria-label="Settings"/)
      assert.notInclude(html, 'href="/plugins"')
    }
  })

  it("puts Work before Automations", () => {
    assert.match(at("/"), /Work.*Automations/s)
  })

  it("has the pages of the work, of what it shares, and of what runs", () => {
    for (const [path, title] of [
      ["/workspaces", "Workspaces"],
      ["/schemas", "Schemas"],
      ["/variables", "Variables"],
      ["/sessions", "Sessions"],
      ["/spaces", "Spaces"],
      ["/spaces/+new", "New space"],
      ["/sessions/multiplex", "Multiplex"],
      ["/automations/hooks", "Hooks"],
      ["/automations/hooks/+new", "New hook"],
      ["/automations/events", "Events"],
      ["/automations/runs", "Runs"],
    ] as const) {
      const html = at(path)
      assert.match(html, new RegExp(`<h1[^>]*>${title}</h1>`), path)
      assert.match(html, /aria-current="page"/, path)
    }
  })

  it("keeps Dave, the sessions and the limits on the right of every page", () => {
    for (const label of ["Dave", "Sessions", "Limits of my plan"]) {
      assert.match(at("/"), new RegExp(`<button[^>]*aria-label="${label}`))
    }
  })

  it("says so when there is no page at the address", () => {
    const html = at("/nope")
    assert.match(html, /<h1[^>]*>Page not found<\/h1>/)
    assert.notInclude(html, "aria-current")
  })

  it("keeps to the writing rules", () => {
    for (const words of [
      ...[CoreMessages, AutomationsMessages, ClaudeMessages, ToolMessages, SpacesMessages],
      ...[WorkMessages, DataMessages, SessionsMessages],
    ]) {
      assert.deepStrictEqual(copyIssues(words), [])
    }
  })
})
