import { readFile, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { Failure } from "@daive/sdk/plugin"
import { Effect } from "effect"
import { afterEach, assert, beforeEach, describe, it } from "vitest"
import { type Answer, automations, type Run, waitingIn } from "../../shared/automations.ts"
import { core } from "../../shared/core.ts"
import { makeFakeClaude } from "../../testing/FakeClaude.ts"
import {
  addNote,
  CONFIG,
  hookOn,
  hooksOf,
  lastRun,
  launch,
  notesOf,
  runsOf,
  until,
} from "../../testing/runs.ts"
import { ask, makeProject, withDaive } from "../../testing/startForTest.ts"

/** An agent that answers a note with another one. */
const Answering = makeFakeClaude(({ item, event, act, say }) =>
  Effect.gen(function* () {
    const title = item?.title ?? event?.title
    yield* say(`I read ${title}`)
    yield* act("notes.add", { note: `About ${title}` })
  }),
)

let project: Awaited<ReturnType<typeof makeProject>>
beforeEach(async () => {
  project = await makeProject()
})
afterEach(() => project.remove())
const daive = (use: (url: string) => Promise<void>, claude = Answering) =>
  withDaive(project.projectFolder, CONFIG, use, claude)

const outcomes = ({ entries }: Run) =>
  entries.flatMap((entry) => (entry.kind === "action" ? [[entry.action, entry.outcome]] : []))

describe("a hook", () => {
  it("starts on its event once I turned it on, and changes nothing before my yes", () =>
    daive(async (url) => {
      await addNote(url, "one")
      assert.isEmpty(await runsOf(url))
      const hook = await hookOn(url)
      assert.strictEqual(hook, "answer-notes")
      await addNote(url, "two")
      const run = await lastRun(url, "waiting")
      assert.strictEqual(run.item?.title, "two")
      assert.deepStrictEqual(run.by, { type: "hook", id: hook, name: "Answer notes" })
      assert.deepStrictEqual(await notesOf(url), ["Hello", "one", "two"])

      const waiting = await ask(url, core, (client) => client.ListWaiting())
      assert.deepInclude(waiting[0]?.items[0], {
        title: "Answer",
        reason: { literal: "Write “About two”" },
        href: `/automations/runs/${run.id}`,
      })
      const [{ id: entry } = { id: "" }] = waitingIn(run)
      await ask(url, automations, (client) =>
        client
          .TurnHookOff({ id: hook })
          .pipe(Effect.andThen(client.AnswerRun({ entry, answer: "yes" }))),
      )
      assert.strictEqual((await lastRun(url, "over")).status, "done")
      assert.deepStrictEqual(await notesOf(url), ["Hello", "one", "two", "About two"])
    }))

  it("starts only when its conditions are true, with what it takes of the event", () =>
    daive(
      async (url) => {
        await hookOn(url, {
          conditions: [{ field: "about", operator: "is", values: ["bug"] }],
          start: { kind: "task", id: "answer", inputs: { tone: "As in {{data.note}}" } },
        })
        await addNote(url, "idea: a dark theme")
        await addNote(url, "bug: it blinks")
        const run = await lastRun(url, "over")
        assert.lengthOf(await runsOf(url), 1)
        assert.deepStrictEqual(run.inputs, { tone: "As in bug: it blinks" })
      },
      makeFakeClaude(() => Effect.void),
    ))

  it("does not start any more once its file changed", () =>
    daive(async (url) => {
      const id = await hookOn(url)
      assert.strictEqual((await hooksOf(url))[0]?.listening, "on")
      const file = join(project.projectFolder, `daive/hooks/${id}.json`)
      await writeFile(file, (await readFile(file, "utf8")).replace("Answer notes", "Something"))
      assert.strictEqual((await hooksOf(url))[0]?.listening, "changed")
      await addNote(url, "one")
      assert.isEmpty(await runsOf(url))
    }))

  it("is not saved over what someone else wrote in its file", () =>
    daive(async (url) => {
      const id = await hookOn(url)
      const [shown] = await hooksOf(url)
      const { name, event, conditions, start, workspace, place } = shown ?? assert.fail("Gone")
      const file = join(project.projectFolder, `daive/hooks/${id}.json`)
      await writeFile(file, (await readFile(file, "utf8")).replace("Answer notes", "Theirs"))
      const refusal = await ask(url, automations, (client) =>
        Effect.flip(
          client.SaveHook({
            ...{ id, was: shown?.version ?? "" },
            hook: { name: `${name}!`, event, conditions, start, workspace, place },
          }),
        ),
      )
      assert.include(String(refusal), "changed since")
      assert.include(await readFile(file, "utf8"), "Theirs")
    }))

  it("is turned off when it keeps starting itself", () =>
    daive(async (url) => {
      await ask(url, automations, (client) =>
        client.SetPermission({ actions: ["notes.add"], permission: "allow" }),
      )
      await hookOn(url)
      await addNote(url, "one")
      await until(
        () => hooksOf(url),
        ([hook]) => hook?.listening === "off",
      )
      const runs = await runsOf(url)
      assert.lengthOf(runs, 11)
      assert.deepInclude((await lastRun(url, "over")).problem, { key: "automations.tooMany" })
    }))

  it("says why it cannot be turned on", () =>
    daive(async (url) => {
      const refusal = (hook: Parameters<typeof hookOn>[1]) =>
        hookOn(url, hook).then(
          () => "on",
          (error) => JSON.stringify(error),
        )
      assert.include(await refusal({ event: "notes.gone" }), "noSuchEvent")
      const start = { kind: "task", inputs: {} }
      assert.include(await refusal({ start: { ...start, id: "gone" } }), "noSuchRunnable")
      assert.include(await refusal({ start: { ...start, id: "mine" } }), "helpers")
      assert.include(await refusal({ workspace: "gone" }), "noSuchWorkspace")
      await ask(url, automations, (client) =>
        client.SaveEvent({
          ...{ name: "deployed", was: null },
          event: { title: "It is deployed", help: "", data: [] },
        }),
      )
      assert.include(
        await refusal({ event: "custom.deployed", place: "isolated" }),
        "needsWorkspace",
      )
    }))

  it("runs nowhere but where a workspace takes the item", () =>
    daive(async (url) => {
      await hookOn(url, { place: null })
      await addNote(url, "one")
      const { status, problem } = await lastRun(url, "over")
      assert.strictEqual(status, "failed")
      assert.deepInclude(problem, { key: "automations.noWorkspace" })
    }))

  it("listens to an event of my own", () =>
    daive(async (url) => {
      const event = {
        ...{ title: "It is deployed", help: "" },
        data: [{ name: "where", required: true, type: { kind: "text" } }],
      } as const
      await ask(url, automations, (client) =>
        client.SaveEvent({ name: "deployed", event, was: null }),
      )
      await hookOn(url, {
        event: "custom.deployed",
        conditions: [{ field: "where", operator: "is", values: ["production"] }],
        start: { kind: "task", id: "count", inputs: {} },
      })
      const emit = (data: Readonly<Record<string, string>>) =>
        ask(url, automations, (client) => client.EmitEvent({ name: "deployed", data }))
      await emit({ where: "staging" })
      await emit({ where: "production" })
      const run = await lastRun(url, "over")
      assert.deepStrictEqual(run.outputs, { total: 1 })
      assert.lengthOf(await runsOf(url), 1)
      let refused = false
      await emit({}).catch(() => {
        refused = true
      })
      assert.isTrue(refused)
    }))
})

describe("a run", () => {
  /** Answers, and waits until the run took it. */
  const say = async (url: string, entry: string, answer: Answer) => {
    await ask(url, automations, (client) => client.AnswerRun({ entry, answer }))
    const [{ id } = { id: "" }] = await runsOf(url)
    await until(
      () => ask(url, automations, (client) => client.ReadRun({ id })),
      (run) => !waitingIn(run).some((one) => one.id === entry),
    )
  }
  /** Starts it, answers what it asks first, and gives the run as it asked. */
  const runAnswering = async (url: string, answer: Answer) => {
    await launch(url, "answer")
    const run = await lastRun(url, "waiting")
    const [{ id: entry } = { id: "" }] = waitingIn(run)
    await say(url, entry, answer)
    return run
  }

  it("is not asked again for what I always allow, until I say so", () =>
    daive(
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

        await launch(url, "answer")
        assert.deepStrictEqual(outcomes(await lastRun(url, "over")), [
          ["notes.add", "done"],
          ["Bash", "done"],
        ])
        await ask(url, automations, (client) =>
          client.PlaceToolRules({ rules: [rule], list: null }),
        )
        assert.isEmpty((await rules()).allow)
        await launch(url, "answer")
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
        ),
      ),
    ))

  it("in auto mode, asks only for what Claude Code did not judge safe", () =>
    daive(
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
    ))

  it("goes as I chose: in auto mode from the start, or asking nobody", () =>
    daive(
      async (url) => {
        const start = async (mode: string) => {
          const values = { mode, turns: 7, model: "haiku", readOutside: "deny" }
          await ask(url, core, (client) => client.SaveSettings({ plugin: "automations", values }))
          await launch(url, "answer")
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
    ))

  it("keeps asking when Claude Code has no auto mode", () =>
    daive(
      async (url) => {
        let refused = false
        await runAnswering(url, "auto").catch(() => {
          refused = true
        })
        assert.isTrue(refused)
        assert.lengthOf(waitingIn(await lastRun(url, "waiting")), 1)
      },
      makeFakeClaude(({ act, started }) =>
        started(Failure.of("No auto mode.")).pipe(Effect.andThen(act("notes.add", { note: "1" }))),
      ),
    ))

  it("gives what its outputs describe", () =>
    daive(async (url) => {
      await launch(url, "count")
      const { status, outputs } = await lastRun(url, "over")
      assert.deepStrictEqual({ status, outputs }, { status: "done", outputs: { total: 1 } })
    }))

  it("does only what it declares, and says why it fails", () =>
    daive(async (url) => {
      await launch(url, "greedy")
      const { status, problem } = await lastRun(url, "over")
      assert.strictEqual(status, "failed")
      assert.include(JSON.stringify(problem), "does not declare")
      assert.deepStrictEqual(await notesOf(url), ["Hello"])
    }))

  it("stops when I say so, and says that what it was doing may be done", () =>
    daive(async (url) => {
      const id = await launch(url, "slow")
      await until(
        () => ask(url, automations, (client) => client.ReadRun({ id })),
        ({ entries }) => entries.length > 0,
      )
      await ask(url, automations, (client) => client.StopRun({ id }))
      const run = await lastRun(url, "over")
      assert.strictEqual(run.status, "stopped")
      assert.deepStrictEqual(outcomes(run), [["notes.slow", "cut"]])
    }))
})

describe("a rule", () => {
  it("is refused when it is none, and is in one list", () =>
    daive(async (url) => {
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
})
