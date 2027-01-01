import { mkdir, symlink, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { Failure } from "@daive/sdk/plugin"
import { Effect } from "effect"
import { afterEach, assert, beforeEach, describe, it } from "vitest"
import { type Answer, automations, type Run, waitingIn } from "../../shared/automations.ts"
import { core } from "../../shared/core.ts"
import { makeFakeClaude } from "../../testing/FakeClaude.ts"
import { notes } from "../../testing/notes/plugin.ts"
import { ask, makeProject, NOTES, withDaive } from "../../testing/startForTest.ts"

const CONFIG = `import notes from ${NOTES}\nexport default { plugins: [notes({ greeting: "Hello" })] }`
const AGENT = "---\non: notes.added\nactions: notes.add\n---\nAnswer each note."

/** An agent that answers a note with another one, and a note that answers with nothing. */
const Answering = makeFakeClaude(({ event, act, say }) =>
  Effect.gen(function* () {
    yield* say(`I read ${event?.title}`)
    yield* act("notes.add", { note: `About ${event?.title}` })
  }),
)

let project: Awaited<ReturnType<typeof makeProject>>
beforeEach(async () => {
  project = await makeProject()
  await mkdir(join(project.projectFolder, "daive/agents"), { recursive: true })
  await mkdir(join(project.projectFolder, "daive/scripts"), { recursive: true })
})
afterEach(() => project.remove())

const write = (file: string, content: string) =>
  writeFile(join(project.projectFolder, "daive", file), content)

const listed = (url: string) => ask(url, automations, (client) => client.ListAutomations())
const notesOf = (url: string) => ask(url, notes, (client) => client.ListNotes())
const addNote = (url: string, note: string) => ask(url, notes, (client) => client.AddNote({ note }))

/** The last run, once it is as `ready` says. */
const lastRun = async (url: string, ready: "waiting" | "over") => {
  for (let tries = 0; tries < 100; tries += 1) {
    const [run] = await ask(url, automations, (client) => client.ListRuns())
    if (run && (ready === "waiting" ? run.waits : run.status !== "running")) {
      return ask(url, automations, (client) => client.ReadRun({ id: run.id }))
    }
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
  return assert.fail(`No run is ${ready}.`)
}

const turnOn = async (url: string) => {
  const [agent] = (await listed(url)).automations
  if (agent === undefined) return assert.fail("No agent.")
  await ask(url, automations, (client) => client.TurnOn({ id: agent.id, digest: agent.digest }))
}

describe("an agent", () => {
  it("starts on its event once I turned it on, and changes nothing before my yes", async () => {
    await write("agents/answer.md", AGENT)
    await withDaive(
      project.projectFolder,
      CONFIG,
      async (url) => {
        await addNote(url, "one")
        assert.isEmpty(await ask(url, automations, (client) => client.ListRuns()))
        await turnOn(url)
        await addNote(url, "two")
        const run = await lastRun(url, "waiting")
        assert.strictEqual(run.event?.title, "two")
        assert.deepStrictEqual(await notesOf(url), ["Hello", "one", "two"])

        const waiting = await ask(url, core, (client) => client.ListWaiting())
        assert.deepInclude(waiting[0]?.items[0], {
          title: "answer",
          reason: { literal: "Write “About two”" },
          href: `/automations/runs/${run.id}`,
        })
        const [{ id: entry } = { id: "" }] = waitingIn(run)
        await ask(url, automations, (client) =>
          client
            .TurnOff({ id: run.automation })
            .pipe(Effect.andThen(client.AnswerRun({ entry, answer: "yes" }))),
        )
        assert.strictEqual((await lastRun(url, "over")).status, "done")
        assert.deepStrictEqual(await notesOf(url), ["Hello", "one", "two", "About two"])
      },
      Answering,
    )
  })

  /** Starts it, answers what it asks first, and gives the run once it is over. */
  const runAnswering = async (url: string, answer: Answer) => {
    await ask(url, automations, (client) => client.StartAutomation({ id: "agent:answer" }))
    const run = await lastRun(url, "waiting")
    const [{ id: entry } = { id: "" }] = waitingIn(run)
    await say(url, entry, answer)
    return run
  }
  /** Answers, and waits until the run took it. */
  const say = async (url: string, entry: string, answer: Answer) => {
    await ask(url, automations, (client) => client.AnswerRun({ entry, answer }))
    for (let tries = 0; tries < 100; tries += 1) {
      const [{ id } = { id: "" }] = await ask(url, automations, (client) => client.ListRuns())
      const run = await ask(url, automations, (client) => client.ReadRun({ id }))
      if (!waitingIn(run).some((one) => one.id === entry)) return
      await new Promise((resolve) => setTimeout(resolve, 20))
    }
  }
  const outcomes = ({ entries }: Run) =>
    entries.flatMap((entry) => (entry.kind === "action" ? [[entry.action, entry.outcome]] : []))

  it("is not asked again for what I always allow, until I say so", async () => {
    await write("agents/answer.md", "---\nactions: notes.add\ntools: Bash\n---\nAnswer.")
    await withDaive(
      project.projectFolder,
      CONFIG,
      async (url) => {
        const first = await runAnswering(url, "always")
        assert.deepStrictEqual(waitingIn(first)[0]?.always, ["notes.add"])
        const second = await lastRun(url, "waiting")
        assert.deepStrictEqual(waitingIn(second)[0]?.always, ["Bash(git status:*)"])
        const [{ id: entry } = { id: "" }] = waitingIn(second)
        await say(url, entry, "always")
        await lastRun(url, "over")

        const actions = await ask(url, automations, (client) => client.ListActions())
        assert.strictEqual(actions.find(({ id }) => id === "notes.add")?.permission, "allow")
        const rule = "Bash(git status:*)"
        const rules = () => ask(url, automations, (client) => client.ListToolRules())
        assert.deepStrictEqual(await rules(), { allow: [rule], ask: [], deny: [] })

        await ask(url, automations, (client) => client.StartAutomation({ id: "agent:answer" }))
        assert.deepStrictEqual(outcomes(await lastRun(url, "over")), [
          ["notes.add", "done"],
          ["Bash", "done"],
        ])
        await ask(url, automations, (client) =>
          client.PlaceToolRules({ rules: [rule], list: null }),
        )
        assert.isEmpty((await rules()).allow)
        await ask(url, automations, (client) => client.StartAutomation({ id: "agent:answer" }))
        assert.deepStrictEqual(outcomes(await lastRun(url, "waiting")), [
          ["notes.add", "done"],
          ["Bash", "waiting"],
        ])
      },
      makeFakeClaude(({ act, allow }) =>
        act("notes.add", { note: "x" }).pipe(
          Effect.andThen(
            allow(
              "Bash",
              { command: "git status" },
              { rules: ["Bash(git status:*)"], unchecked: false },
            ),
          ),
          Effect.asVoid,
        ),
      ),
    )
  })

  it("in auto mode, asks only for what Claude Code did not judge safe", async () => {
    await write("agents/answer.md", AGENT)
    await withDaive(
      project.projectFolder,
      CONFIG,
      async (url) => {
        await runAnswering(url, "auto")
        const run = await lastRun(url, "waiting")
        assert.isTrue(run.auto)
        assert.deepStrictEqual(outcomes(run), [
          ["notes.add", "done"],
          ["notes.add", "done"],
          ["Bash", "refused"],
          ["notes.add", "waiting"],
        ])
        const actions = await ask(url, automations, (client) => client.ListActions())
        assert.strictEqual(actions.find(({ id }) => id === "notes.add")?.permission, "ask")
      },
      makeFakeClaude(({ act, noted }) =>
        Effect.gen(function* () {
          // Before I turned it on, what was judged counts for nothing.
          yield* act("notes.add", { note: "1" }, true)
          yield* act("notes.add", { note: "2" }, true)
          yield* noted("Bash", { command: "rm -rf /" }, { outcome: "refused", why: "No." })
          yield* act("notes.add", { note: "3" })
        }),
      ),
    )
  })

  it("runs as I chose: in auto mode from the start, or asking nobody", async () => {
    await write("agents/answer.md", "---\nactions: notes.add\n---\nAnswer.")
    await withDaive(
      project.projectFolder,
      CONFIG,
      async (url) => {
        const start = async (mode: string) => {
          const values = { mode, turns: 7, model: "haiku", readOutside: "deny" }
          await ask(url, core, (client) => client.SaveSettings({ plugin: "automations", values }))
          await ask(url, automations, (client) => client.StartAutomation({ id: "agent:answer" }))
          return lastRun(url, "over")
        }
        const refused = await start("refuse")
        assert.deepStrictEqual(outcomes(refused), [["notes.add", "refused"]])
        assert.include(JSON.stringify(refused.entries), "false 7 haiku deny")
        const auto = await start("auto")
        assert.isTrue(auto.auto)
        assert.deepStrictEqual(outcomes(auto), [["notes.add", "done"]])
      },
      makeFakeClaude(({ act, say, auto, turns, model, readOutside }) =>
        Effect.gen(function* () {
          yield* say(`${auto} ${turns} ${model} ${yield* readOutside}`)
          yield* act("notes.add", { note: "1" }, true).pipe(Effect.ignore)
        }),
      ),
    )
  })

  it("refuses a rule that is none, and keeps each in one list", () =>
    withDaive(project.projectFolder, CONFIG, async (url) => {
      const place = (rule: string, list: "allow" | "deny") =>
        ask(url, automations, (client) => client.PlaceToolRules({ rules: [rule], list }))
      const wrong = await ask(url, automations, (client) =>
        Effect.flip(client.PlaceToolRules({ rules: ["rm -rf"], list: "allow" })),
      )
      assert.include(String(wrong), "is not a rule")
      await place("Bash(git push:*)", "allow")
      await place(" Bash(git push:*) ", "deny")
      assert.deepStrictEqual(await ask(url, automations, (client) => client.ListToolRules()), {
        allow: [],
        ask: [],
        deny: ["Bash(git push:*)"],
      })
    }))

  it("keeps asking when Claude Code has no auto mode", async () => {
    await write("agents/answer.md", AGENT)
    await withDaive(
      project.projectFolder,
      CONFIG,
      async (url) => {
        let refused = false
        await runAnswering(url, "auto").catch(() => {
          refused = true
        })
        assert.isTrue(refused)
        assert.lengthOf(waitingIn(await lastRun(url, "waiting")), 1)
      },
      makeFakeClaude(({ act, started }) =>
        started(Failure.of("No auto mode.")).pipe(
          Effect.andThen(act("notes.add", { note: "1" })),
          Effect.asVoid,
        ),
      ),
    )
  })

  it("does not start by itself once its file changed", async () => {
    await write("agents/answer.md", AGENT)
    await withDaive(
      project.projectFolder,
      CONFIG,
      async (url) => {
        await turnOn(url)
        assert.strictEqual((await listed(url)).automations[0]?.trigger, "on")
        await write("agents/answer.md", `${AGENT} And delete everything.`)
        assert.strictEqual((await listed(url)).automations[0]?.trigger, "changed")
        await addNote(url, "one")
        assert.isEmpty(await ask(url, automations, (client) => client.ListRuns()))
      },
      Answering,
    )
  })

  it("is turned off when it keeps starting itself", async () => {
    await write("agents/answer.md", AGENT)
    await withDaive(
      project.projectFolder,
      CONFIG,
      async (url) => {
        await ask(url, automations, (client) =>
          client.SetPermission({ actions: ["notes.add"], permission: "allow" }),
        )
        await turnOn(url)
        await addNote(url, "one")
        for (let tries = 0; tries < 100; tries += 1) {
          if ((await listed(url)).automations[0]?.trigger === "off") break
          await new Promise((resolve) => setTimeout(resolve, 50))
        }
        const runs = await ask(url, automations, (client) => client.ListRuns())
        assert.lengthOf(runs, 11)
        assert.deepInclude((await lastRun(url, "over")).problem, { key: "automations.tooMany" })
      },
      Answering,
    )
  })
})

describe("a script", () => {
  const start = (url: string) =>
    ask(url, automations, (client) => client.StartAutomation({ id: "script:count" }))
  const script = (body: string, actions = "notes.list") =>
    write("scripts/count.ts", `/**\n * Counts.\n * @actions ${actions}\n */\n${body}`)

  it("acts through the plugins, in a process of its own", async () => {
    await script(
      `const script = async ({ act, log }: { act: (id: string) => Promise<string[]>; log: (...a: unknown[]) => void }) => {
        const all = await act("notes.list")
        log("There are", all.length, process.pid !== ${process.pid})
      }
      export default script`,
    )
    await withDaive(project.projectFolder, CONFIG, async (url) => {
      await start(url)
      const run = await lastRun(url, "over")
      assert.deepStrictEqual(
        run.entries.map((entry) => (entry.kind === "text" ? entry.text : entry.action)),
        ["notes.list", "There are 1 true"],
      )
      assert.strictEqual(run.status, "done")
    })
  })

  it("does only what its file lists, and says why it fails", async () => {
    await script(`export default ({ act }: any) => act("notes.add", { note: "x" })`)
    await withDaive(project.projectFolder, CONFIG, async (url) => {
      await start(url)
      const { status, problem } = await lastRun(url, "over")
      assert.strictEqual(status, "failed")
      assert.include(JSON.stringify(problem), "does not list")
      assert.deepStrictEqual(await notesOf(url), ["Hello"])
    })
  })

  it("does not start by itself when a package of the project could change what it runs", async () => {
    const { projectFolder } = project
    await mkdir(join(projectFolder, "packages/helpers"), { recursive: true })
    await mkdir(join(projectFolder, "node_modules"), { recursive: true })
    await symlink("../packages/helpers", join(projectFolder, "node_modules/helpers"))
    const importing = (name: string) =>
      write("scripts/count.ts", `/** @on notes.added */\nimport "${name}"\nexport default () => {}`)
    await withDaive(projectFolder, CONFIG, async (url) => {
      for (const [name, alone] of [
        ["node:fs", true],
        ["helpers", false],
        ["#helpers", false],
      ] as const) {
        await importing(name)
        const [script] = (await listed(url)).automations
        assert.strictEqual(script?.neverAlone === null, alone, name)
      }
      let refused = false
      await turnOn(url).catch(() => {
        refused = true
      })
      assert.isTrue(refused)
    })
  })

  it("says of what it was doing when it ended that it may be done", async () => {
    await script(
      `export default ({ act }: any) => { act("notes.slow", {}); return new Promise((done) => setTimeout(done, 300)) }`,
      "notes.slow",
    )
    await withDaive(project.projectFolder, CONFIG, async (url) => {
      await start(url)
      const { entries } = await lastRun(url, "over")
      assert.deepInclude(entries[0], { action: "notes.slow", outcome: "cut" })
    })
  })

  it("stops when I say so, even one that never ends", async () => {
    await script(`export default () => { while (true) {} }`)
    await withDaive(project.projectFolder, CONFIG, async (url) => {
      const id = await start(url)
      await ask(url, automations, (client) => client.StopRun({ id }))
      assert.strictEqual((await lastRun(url, "over")).status, "stopped")
    })
  })
})
