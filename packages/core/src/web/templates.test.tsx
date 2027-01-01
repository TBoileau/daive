// @vitest-environment happy-dom

import { literal } from "@daive/sdk/i18n"
import { templatesOf } from "@daive/sdk/plugin"
import { TemplateSlot, templatesAtom, type WebPlugin } from "@daive/sdk/web"
import { RegistryProvider } from "@effect/atom-react"
import { AsyncResult } from "effect/reactivity"
import type { ReactNode } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { assert, describe, it, vi } from "vitest"
import { core, DRAWING } from "../shared/core.ts"
import { notes } from "../testing/notes/plugin.ts"
import notesWeb from "../testing/notes/web.tsx"
import { App } from "./App.tsx"
import { type Say, SayContext } from "./templates/say.ts"

vi.stubGlobal("fetch", () => new Promise(() => {}))

/** A page with a template in it, when the server has `all`. */
const drawn = (
  slot: Parameters<typeof TemplateSlot>[0],
  all = templatesOf(notes),
  {
    idle = false,
    around = (one: ReactNode) => one,
  }: { readonly idle?: boolean; readonly around?: (slot: ReactNode) => ReactNode } = {},
) => {
  history.replaceState(null, "", "/notes/slot")
  const component = () => around(<TemplateSlot {...slot} />)
  const holder: WebPlugin = {
    plugin: notes,
    contribution: {
      ...notesWeb.contribution,
      pages: [{ path: "/slot", component, title: literal("Slot") }],
    },
  }
  return renderToStaticMarkup(
    <RegistryProvider initialValues={[[templatesAtom, AsyncResult.success(all)]]}>
      <App plugins={[holder]} idle={idle ? [notesWeb] : []} />
    </RegistryProvider>,
  )
}

describe("what Claude draws", () => {
  const content = { type: "comparison", choices: [{ name: "Postgres" }, { name: "SQLite" }] }
  const choice = (say: Say | null) => {
    const info = templatesOf(core).find(({ id }) => id === DRAWING)
    if (info === undefined) throw new Error("no drawing")
    return drawn(
      { template: DRAWING, inputs: { title: "Which", content }, place: "session" },
      [info],
      {
        around: (slot) => <SayContext value={say}>{slot}</SayContext>,
      },
    )
  }
  it("is chosen from in a session, and only looked at elsewhere", () => {
    assert.include(
      choice(async () => true),
      "Pick Postgres",
    )
    const looked = choice(null)
    assert.include(looked, "SQLite")
    assert.notInclude(looked, "Pick Postgres")
  })
})

describe("a template in its place", () => {
  it("is drawn by its plugin with its inputs", () => {
    assert.include(
      drawn({ template: "notes.one", inputs: { note: "1" }, place: "home" }),
      "It is note 1",
    )
  })
  it("keeps its place and says why when it cannot be shown", () => {
    assert.include(drawn({ template: "notes.one", place: "home" }), "“Note” is missing")
    const off = drawn({ template: "notes.one", inputs: { note: "1" }, place: "home" }, [], {
      idle: true,
    })
    assert.include(off, "One note")
    assert.include(off, "Notes does not run.")
    assert.include(drawn({ template: "mine.gone", place: "home", name: "My board" }), "My board")
  })
  it("shows mine where I put it in the place of another", () => {
    const [one] = templatesOf(notes)
    if (one === undefined) throw new Error("no template")
    const mine = {
      ...one,
      id: "templates.mine",
      name: literal("Mine"),
      draws: { plugin: "gone", name: "x" },
    }
    const html = drawn({ template: "notes.one", inputs: { note: "1" }, place: "home" }, [
      { ...one, replacedBy: "templates.mine" },
      mine,
    ])
    assert.include(html, "Mine")
    assert.include(html, "could not be loaded")
    // It asks for what this place does not have.
    const { note } = notes.templates.one.inputs
    const other = { ...mine, inputs: { other: note } }
    assert.include(
      drawn({ template: "notes.one", inputs: { note: "1" }, place: "home" }, [
        { ...one, replacedBy: mine.id },
        other,
      ]),
      "It is note 1",
    )
  })
})
