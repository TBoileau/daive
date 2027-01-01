import { execFile } from "node:child_process"
import { mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { promisify } from "node:util"
import { Contracts, type WorkItem } from "@daive/sdk/server"
import { pluginServices } from "@daive/sdk/testing"
import { Effect } from "effect"
import { afterEach, assert, beforeEach, describe, it } from "vitest"
import { makeWorkspaces, type Workspaces } from "./Workspaces.ts"

const git = async (folder: string, ...args: ReadonlyArray<string>) =>
  (
    await promisify(execFile)("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...args], {
      cwd: folder,
    })
  ).stdout.trim()

let root: string
/** The one who writes the pull requests, and the clone I work in. */
let theirs: string
let mine: string
const commit = async (folder: string, name: string) => {
  await writeFile(join(folder, name), name)
  await git(folder, "add", ".")
  await git(folder, "commit", "-m", name)
}
const push = async (branch: string) => {
  await git(theirs, "switch", "-C", branch, "main")
  await commit(theirs, `${branch.replaceAll("/", "-")}.txt`)
  await git(theirs, "push", "-f", "origin", branch)
}
beforeEach(async () => {
  root = await realpath(await mkdtemp(join(tmpdir(), "daive-workspaces-")))
  theirs = join(root, "theirs")
  mine = join(root, "mine")
  await git(root, "init", "--bare", "-b", "main", "origin.git")
  await git(root, "clone", "origin.git", "theirs")
  await git(theirs, "switch", "-C", "main")
  await commit(theirs, "a.txt")
  await git(theirs, "push", "origin", "main")
  await push("fix")
  await git(root, "clone", "origin.git", "mine")
})
afterEach(() => rm(root, { recursive: true, force: true }))

const inWorkspace = <A>(use: (workspaces: Workspaces) => Effect.Effect<A, unknown>, path = mine) =>
  Effect.runPromise(
    Effect.gen(function* () {
      return yield* use(
        yield* makeWorkspaces({
          ...{ projectFolder: path, scratchFolder: join(root, "scratch") },
          contracts: yield* Contracts,
          settings: Effect.succeed({ worktrees: ".claude/worktrees", branches: "daive/" }),
        }),
      )
    }).pipe(Effect.scoped, Effect.provide(pluginServices("work"))),
  )
const enter = (workspaces: Workspaces, branch: string) =>
  Effect.gen(function* () {
    const [workspace] = yield* workspaces.all
    const item = {
      ...{ store: "a.a", id: "1", title: "Fix the cart", href: null, values: {} },
      checkout: { remote: join(root, "origin.git"), branch },
    } as unknown as WorkItem
    return yield* workspaces.enter(workspace ?? null, "branch", { name: "Review", item })
  })

describe("a run on the branch of an item", () => {
  it("has a copy on it, brought to what was pushed since", () =>
    inWorkspace((workspaces) =>
      Effect.gen(function* () {
        const first = yield* enter(workspaces, "fix")
        assert.strictEqual(first.branch, "fix")
        yield* Effect.promise(async () => {
          await commit(theirs, "more.txt")
          await git(theirs, "push", "origin", "fix")
        })
        const again = yield* enter(workspaces, "fix")
        assert.strictEqual(again.folder, first.folder)
        const more = yield* Effect.promise(() => readFile(join(again.folder, "more.txt"), "utf8"))
        assert.strictEqual(more, "more.txt")
      }),
    ))

  it("is out of the folder I work in, though the branch is out there", async () => {
    await git(mine, "switch", "fix")
    const { folder, branch } = await inWorkspace((workspaces) => enter(workspaces, "fix"))
    assert.notStrictEqual(folder, mine)
    assert.strictEqual(branch, "daive/fix-the-cart")
    assert.strictEqual(await readFile(join(folder, "fix.txt"), "utf8"), "fix.txt")
  })

  it("starts again once its folder was deleted by hand", () =>
    inWorkspace((workspaces) =>
      Effect.gen(function* () {
        const { folder } = yield* enter(workspaces, "fix")
        yield* Effect.promise(() => rm(folder, { recursive: true }))
        assert.strictEqual((yield* enter(workspaces, "fix")).branch, "fix")
      }),
    ))

  it("has its own folder, though another branch comes down to the same word", async () => {
    await push("feat/cart")
    await push("feat-cart")
    await inWorkspace((workspaces) =>
      Effect.gen(function* () {
        const one = yield* enter(workspaces, "feat/cart")
        const other = yield* enter(workspaces, "feat-cart")
        assert.notStrictEqual(one.folder, other.folder)
        assert.strictEqual(other.branch, "feat-cart")
      }),
    )
  })
})

describe("the worktrees of a workspace", () => {
  it("never have the folder I work in, though it is one itself", async () => {
    const linked = join(root, "linked")
    await git(mine, "worktree", "add", linked, "-b", "linked")
    await inWorkspace(
      (workspaces) =>
        Effect.gen(function* () {
          const [workspace] = yield* workspaces.all
          const id = workspace?.id ?? ""
          assert.isEmpty(yield* workspaces.worktrees(id))
          yield* Effect.flip(workspaces.removeWorktree(id, linked, true))
          assert.strictEqual(yield* Effect.promise(() => realpath(linked)), linked)
        }),
      linked,
    )
  })
})
