import { Effect } from "effect"
import { assert } from "vitest"
import { automations, type Hook } from "../shared/automations.ts"
import { work } from "../shared/work.ts"
import { notes } from "./notes/plugin.ts"
import { ask, NOTES } from "./startForTest.ts"

export const CONFIG = `import notes from ${NOTES}\nexport default { plugins: [notes({ greeting: "Hello" })] }`

/** Asks again until it is as I want: what is started goes on by itself. */
export const until = async <A>(read: () => Promise<A>, ready: (value: A) => boolean) => {
  for (let tries = 0; tries < 150; tries += 1) {
    const value = await read()
    if (ready(value)) return value
    await new Promise((resolve) => setTimeout(resolve, 30))
  }
  return assert.fail(`It never came: ${JSON.stringify(await read())}`)
}

export const notesOf = (url: string) => ask(url, notes, (client) => client.ListNotes())
export const addNote = (url: string, note: string) =>
  ask(url, notes, (client) => client.AddNote({ note }))
export const runsOf = (url: string) => ask(url, automations, (client) => client.ListRuns())

/** The last run, once it is as `ready` says. */
export const lastRun = async (url: string, ready: "waiting" | "over") => {
  const [run] = await until(
    () => runsOf(url),
    ([run]) => run !== undefined && (ready === "waiting" ? run.waits : run.status !== "running"),
  )
  return ask(url, automations, (client) => client.ReadRun({ id: run?.id ?? "" }))
}

/** Starts a task of the notes, in no workspace. */
export const launch = async (url: string, id: string) => {
  const href = await ask(url, work, (client) =>
    client.Launch({
      target: { type: "runnable", kind: "task", id, inputs: {} },
      ...{ item: null, workspace: null, place: "none", rule: null },
    }),
  )
  return href.split("/").at(-1) ?? ""
}

const HOOK: Hook = {
  ...{ name: "Answer notes", event: "notes.added", conditions: [] },
  start: { kind: "task", id: "answer", inputs: {} },
  ...{ workspace: null, place: "none" },
}

export const hooksOf = (url: string) =>
  ask(url, automations, (client) => Effect.map(client.ListHooks(), ({ hooks }) => hooks))

/** Saves a hook, and lets it start by itself. */
export const hookOn = async (url: string, hook: Partial<Hook> = {}) => {
  const id = await ask(url, automations, (client) =>
    client.SaveHook({ id: null, was: null, hook: { ...HOOK, ...hook } }),
  )
  const digest = (await hooksOf(url)).find((one) => one.id === id)?.digest ?? ""
  await ask(url, automations, (client) => client.TurnHookOn({ id, digest }))
  return id
}
