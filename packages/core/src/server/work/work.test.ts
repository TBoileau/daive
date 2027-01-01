import { execFile } from "node:child_process"
import { mkdir, realpath, rm, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { promisify } from "node:util"
import type { LaunchTarget, WorkspaceRule } from "@daive/sdk/work"
import { Effect } from "effect"
import { afterEach, assert, beforeEach, describe, it } from "vitest"
import { automations } from "../../shared/automations.ts"
import { work } from "../../shared/work.ts"
import { makeFakeClaude } from "../../testing/FakeClaude.ts"
import { addNote, CONFIG, hookOn, lastRun } from "../../testing/runs.ts"
import { ask, makeProject, withDaive } from "../../testing/startForTest.ts"

const Quiet = makeFakeClaude(() => Effect.void)
const git = (folder: string, ...args: ReadonlyArray<string>) =>
  promisify(execFile)("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...args], {
    cwd: folder,
  })

let project: Awaited<ReturnType<typeof makeProject>>
let api: string
beforeEach(async () => {
  project = await makeProject()
  api = join(await realpath(project.projectFolder), "api")
  await mkdir(api)
  await git(api, "init", "-b", "main")
  await writeFile(join(api, "a.txt"), "a")
  await git(api, "add", ".")
  await git(api, "commit", "-m", "first")
})
afterEach(() => project.remove())
const daive = (use: (url: string) => Promise<void>) =>
  withDaive(project.projectFolder, CONFIG, use, Quiet)

const ANSWER: LaunchTarget = { type: "runnable", kind: "task", id: "answer", inputs: {} }
const add = (url: string) => ask(url, work, (client) => client.AddWorkspace({ path: api }))
const workspace = async (url: string, id: string) =>
  (await ask(url, work, (client) => client.ListWorkspaces())).workspaces.find(
    (one) => one.id === id,
  )
const plan = (url: string, note: string, picked: string | null = null) =>
  ask(url, work, (client) =>
    client.PlanLaunch({ item: { store: "notes.notes", id: note }, workspace: picked }),
  )
const change = async (url: string, id: string, rules: ReadonlyArray<WorkspaceRule>) => {
  const was = (await workspace(url, id))?.version ?? ""
  await ask(url, work, (client) => client.ChangeWorkspace({ id, was, name: "API", rules }))
}
const ABOUT_API: WorkspaceRule = {
  type: "filter",
  store: "notes.notes",
  conditions: [{ field: "about", operator: "is", values: ["api"] }],
}

describe("a launch", () => {
  it("asks where when no rule says it, then keeps the rule", () =>
    daive(async (url) => {
      await addNote(url, "api: it is slow")
      const id = await add(url)
      assert.deepInclude(await plan(url, "1"), { workspace: null, because: null, suggested: null })
      assert.deepInclude(await plan(url, "1", id), {
        ...{ workspace: id, because: null, place: "isolated", branch: null },
        suggested: ABOUT_API,
      })

      const href = await ask(url, work, (client) =>
        client.Launch({
          ...{ target: ANSWER, item: { store: "notes.notes", id: "1" } },
          ...{ workspace: id, place: "isolated", rule: ABOUT_API },
        }),
      )
      const run = await lastRun(url, "over")
      assert.strictEqual(href, `/automations/runs/${run.id}`)
      assert.strictEqual(run.workspace, id)
      assert.match(run.branch ?? "", /^daive\//)
      assert.isTrue(run.folder.startsWith(join(api, ".claude/worktrees")), run.folder)
      assert.strictEqual(
        (await git(run.folder, "branch", "--show-current")).stdout.trim(),
        run.branch,
      )
      // What it is kept in is no change of the repository.
      assert.strictEqual((await git(api, "status", "--porcelain")).stdout, "")

      assert.deepStrictEqual((await workspace(url, id))?.rules, [ABOUT_API])
      const found = await plan(url, "1")
      assert.strictEqual(found.workspace, id)
      assert.isNotNull(found.because)
      assert.isNull(found.suggested)

      const [worktree] = await ask(url, work, (client) => client.ListWorktrees({ id }))
      assert.deepInclude(worktree, { path: run.folder, branch: run.branch, changed: 0 })
      await ask(url, work, (client) =>
        client.RemoveWorktree({ id, path: run.folder, force: false }),
      )
      assert.isEmpty(await ask(url, work, (client) => client.ListWorktrees({ id })))
    }))

  it("offers the rule of a plugin before one on a field", () =>
    daive(async (url) => {
      await addNote(url, "api: look at @api")
      const id = await add(url)
      const rule = { type: "kind", store: "notes.notes", kind: "notes.named", values: {} } as const
      assert.deepStrictEqual((await plan(url, "1", id)).suggested, rule)
      await change(url, id, [rule])
      assert.strictEqual((await plan(url, "1")).workspace, id)
      assert.strictEqual((await plan(url, "0")).workspace, null)
    }))

  it("refuses what does not work on the item, and a rule that is not finished", () =>
    daive(async (url) => {
      const id = await add(url)
      const refusal = (target: LaunchTarget, rule: WorkspaceRule | null) =>
        ask(url, work, (client) =>
          Effect.flip(
            client.Launch({
              ...{ target, item: { store: "notes.notes", id: "0" }, workspace: id },
              ...{ place: "folder", rule },
            }),
          ),
        ).then(String)
      assert.include(await refusal({ ...ANSWER, id: "count" }, null), "does not work on this")
      const gone = { type: "kind", store: "notes.notes", kind: "gone", values: {} } as const
      assert.include(await refusal(ANSWER, gone), "not finished")
      assert.isEmpty((await workspace(url, id))?.rules)
      assert.isEmpty(await ask(url, automations, (client) => client.ListRuns()))
    }))

  it("keeps a rule once it started, and once alone", () =>
    daive(async (url) => {
      const id = await add(url)
      const before = (await workspace(url, id))?.version ?? ""
      const start = (place: "isolated" | "folder") =>
        ask(url, work, (client) =>
          Effect.exit(
            client.Launch({
              ...{ target: ANSWER, item: { store: "notes.notes", id: "0" }, workspace: id },
              ...{ place, rule: ABOUT_API },
            }),
          ),
        )
      await rm(join(api, ".git", "refs"), { recursive: true })
      assert.strictEqual((await start("isolated"))._tag, "Failure")
      assert.isEmpty((await workspace(url, id))?.rules)
      await start("folder")
      await start("folder")
      assert.lengthOf((await workspace(url, id))?.rules ?? [], 1)
      // What a page read before would take it away.
      const stale = await ask(url, work, (client) =>
        Effect.exit(client.ChangeWorkspace({ id, was: before, name: "API", rules: [] })),
      )
      assert.strictEqual(stale._tag, "Failure")
    }))

  it("trusts the folder it is started in, and another once I say so", () =>
    daive(async (url) => {
      const id = await add(url)
      assert.isFalse((await workspace(url, id))?.trusted)
      await ask(url, work, (client) => client.TrustWorkspace({ id, trusted: true }))
      assert.isTrue((await workspace(url, id))?.trusted)
      const { workspaces } = await ask(url, work, (client) => client.ListWorkspaces())
      assert.isTrue(workspaces[0]?.trusted)
    }))

  it("in a folder that is no repository, works in it", () =>
    daive(async (url) => {
      const { workspaces } = await ask(url, work, (client) => client.ListWorkspaces())
      const [first] = workspaces
      assert.strictEqual(first?.kind, "folder")
      assert.strictEqual((await plan(url, "0", first?.id ?? "")).place, "folder")
    }))
})

describe("a hook", () => {
  it("runs in the workspace whose rule takes the item, apart from what is in it", () =>
    daive(async (url) => {
      const id = await add(url)
      await change(url, id, [ABOUT_API])
      await hookOn(url, { place: null })
      await addNote(url, "api: it is slow")
      const { status, workspace, branch, folder } = await lastRun(url, "over")
      assert.deepStrictEqual({ status, workspace }, { status: "done", workspace: id })
      assert.isNotNull(branch)
      assert.notStrictEqual(folder, api)
    }))
})

describe("a view", () => {
  it("is a store with conditions, in a file of the project", () =>
    daive(async (url) => {
      await addNote(url, "api: it is slow")
      const conditions = ABOUT_API.conditions
      const id = await ask(url, work, (client) =>
        client.SaveView({
          id: null,
          was: null,
          store: "notes.notes",
          name: "About the API",
          conditions,
        }),
      )
      const views = await ask(url, work, (client) => client.ListViews())
      assert.deepStrictEqual(
        views.map((view) => [view.id, view.builtIn]),
        [
          ["notes.all", true],
          [id, false],
        ],
      )
      const { items, total } = await ask(url, work, (client) =>
        client.ListItems({ store: "notes.notes", conditions, most: 10 }),
      )
      assert.strictEqual(total, 1)
      assert.strictEqual(items[0]?.title, "api: it is slow")
    }))
})
