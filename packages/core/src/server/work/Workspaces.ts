import { createHash, randomUUID } from "node:crypto"
import { appendFile, mkdir, readdir, readFile, realpath, rmdir, stat } from "node:fs/promises"
import { homedir } from "node:os"
import { basename, isAbsolute, join, relative, resolve } from "node:path"
import type { Text } from "@daive/sdk/i18n"
import { accepts, Failure, initialOf, type ValuesOf } from "@daive/sdk/plugin"
import {
  Changes,
  type Contracts,
  Documents,
  ruleKindContract,
  slugOf,
  storeContract,
  type WorkItem,
} from "@daive/sdk/server"
import {
  isSameRepository,
  matches,
  placeIn,
  type RunPlace,
  type Workspace,
  WorkspaceRule,
} from "@daive/sdk/work"
import { Clock, Effect, Schema } from "effect"
import type { Worktree, work } from "../../shared/work.ts"
import { WorkMessages } from "../../shared/workMessages.ts"
import { atHome } from "../atHome.ts"
import type { Station } from "../automations/Caller.ts"
import { keyedLock } from "../keyedLock.ts"
import { git, gitOr, repositoryAt, worktreesOf } from "./git.ts"

/** What is kept of one: the rest is asked of its folder. */
const Kept = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  path: Schema.String,
  rules: Schema.Array(WorkspaceRule),
  trusted: Schema.Boolean,
})
type Kept = typeof Kept.Type

/** How long what git said of a folder is believed. */
const FRESH = 30_000

/**
 * The branch of an item in a workspace, when it is one of its repository. Without a repository, a
 * branch is only how the work on the item would be called.
 */
export const branchIn = ({ remote }: Workspace, item: WorkItem | null): string | null => {
  const checkout = item?.checkout
  return checkout?.remote != null && remote !== null && isSameRepository(remote, checkout.remote)
    ? checkout.branch
    : null
}

/** A mark of what its page changes, a rule kept by a launch included. */
const versionOf = ({ name, rules }: Kept) =>
  createHash("sha256")
    .update(JSON.stringify([name, rules]))
    .digest("hex")

const attempt = <A>(run: () => Promise<A>) => Effect.tryPromise({ try: run, catch: Failure.from })

const expanded = (path: string) => atHome(path.trim())

/** The folders work is done in, what belongs to each, and the copies runs work in. */
export const makeWorkspaces = Effect.fn("makeWorkspaces")(function* (parts: {
  readonly projectFolder: string
  /** Where what works in no workspace has a folder of its own. */
  readonly scratchFolder: string
  readonly contracts: Contracts["Service"]
  readonly settings: Effect.Effect<ValuesOf<typeof work.settings>>
}) {
  const { contracts, settings, projectFolder, scratchFolder } = parts
  const changes = yield* Changes
  const documents = yield* Documents
  const kept = yield* documents.open("workspaces", Schema.NullOr(Schema.Array(Kept)), null)
  /** Git refuses two worktrees at once in a repository. */
  const inTurn = keyedLock()
  const known = new Map<
    string,
    { readonly at: number } & Pick<Workspace, "kind" | "remote" | "defaultBranch" | "available">
  >()

  const look = Effect.fnUntraced(function* (path: string) {
    const now = yield* Clock.currentTimeMillis
    const before = known.get(path)
    if (before !== undefined && now - before.at < FRESH) return before
    const available = yield* Effect.promise(() =>
      stat(path).then(
        (found) => found.isDirectory(),
        () => false,
      ),
    )
    const repository = available ? yield* repositoryAt(path) : null
    const seen = {
      at: now,
      available,
      kind: repository === null ? ("folder" as const) : ("repository" as const),
      remote: repository?.remote ?? null,
      defaultBranch: repository?.defaultBranch ?? null,
    }
    known.set(path, seen)
    return seen
  })

  const idFor = (name: string, taken: ReadonlyArray<Kept>) => {
    const base = slugOf(name) || "workspace"
    let id = base
    for (let n = 2; taken.some((one) => one.id === id); n += 1) id = `${base}-${n}`
    return id
  }
  const keptAt = (path: string, others: ReadonlyArray<Kept>): Kept => {
    const name = basename(path) || path
    return { id: idFor(name, others), name, path, rules: [], trusted: path === projectFolder }
  }
  // The folder Daive is started in is where one works first; removed, it does not come back.
  const ofKept = (all: ReadonlyArray<Kept> | null) => all ?? [keptAt(projectFolder, [])]

  const whole = (one: Kept) =>
    Effect.map(
      look(one.path),
      ({ at: _, ...seen }): Workspace => ({ ...one, ...seen, version: versionOf(one) }),
    )
  const all = Effect.flatMap(kept.get, (list) =>
    Effect.forEach(ofKept(list), whole, { concurrency: 8 }),
  )
  const find = Effect.fnUntraced(function* (id: string) {
    const found = ofKept(yield* kept.get).find((one) => one.id === id)
    return found === undefined
      ? yield* Failure.of(`There is no workspace "${id}".`)
      : yield* whole(found)
  })
  const update = (change: (all: ReadonlyArray<Kept>) => ReadonlyArray<Kept>) =>
    kept.update((list) => change(ofKept(list))).pipe(Effect.andThen(changes.publish))

  /** Whether a rule takes an item. One that cannot tell, for its plugin is gone, takes nothing. */
  const takes = Effect.fnUntraced(function* (
    rule: WorkspaceRule,
    item: WorkItem,
    workspace: Workspace,
  ) {
    if (rule.store !== item.store) return false
    if (rule.type === "filter") {
      const store = (yield* contracts.sources(storeContract)).find(({ id }) => id === item.store)
      // Without a condition, it would take them all.
      if (store === undefined || rule.conditions.length === 0) return false
      const { fields } = yield* store.info
      return matches(fields, rule.conditions, item.values, yield* Clock.currentTimeMillis)
    }
    const kind = (yield* contracts.sources(ruleKindContract)).find(({ id }) => id === rule.kind)
    if (kind === undefined) return false
    const values = Object.fromEntries(
      Object.entries(kind.form).map(([name, setting]) => {
        const given = rule.values[name]
        return [name, accepts(setting, given) ? given : initialOf(setting)]
      }),
    )
    return yield* kind
      .matches(item, values, workspace)
      .pipe(
        Effect.catch((failure) =>
          Effect.as(Effect.logWarning(`The rule "${rule.kind}" could not tell`, failure), false),
        ),
      )
  })

  const of = Effect.fn("workspaces.of")(function* (
    item: WorkItem,
  ): Effect.fn.Return<{ readonly workspace: Workspace; readonly because: Text } | null> {
    const list = (yield* all).filter(({ available }) => available)
    for (const workspace of list) {
      for (const rule of workspace.rules) {
        if (yield* takes(rule, item, workspace)) {
          return {
            workspace,
            because: WorkMessages.text("becauseRule", { workspace: workspace.name }),
          }
        }
      }
    }
    const { remote } = item.checkout
    const clone =
      remote === null
        ? undefined
        : list.find((one) => one.remote !== null && isSameRepository(one.remote, remote))
    return clone === undefined
      ? null
      : {
          workspace: clone,
          because: WorkMessages.text("becauseClone", { workspace: clone.name }),
        }
  })

  const rootOf = Effect.fnUntraced(function* ({ path }: Workspace) {
    const { worktrees } = yield* settings
    return resolve(path, expanded(worktrees))
  })

  /** Keeps the copies out of what git says changed in the folder itself. */
  const exclude = Effect.fnUntraced(function* (workspace: Workspace, root: string) {
    const inside = relative(workspace.path, root)
    if (inside === "" || inside.startsWith("..") || isAbsolute(inside)) return
    const file = resolve(
      workspace.path,
      yield* git(workspace.path, "rev-parse", "--git-path", "info/exclude"),
    )
    const line = `/${inside}/`
    yield* attempt(async () => {
      const before = await readFile(file, "utf8").catch(() => "")
      if (before.split("\n").includes(line)) return
      await mkdir(join(file, ".."), { recursive: true })
      await appendFile(file, `${before === "" || before.endsWith("\n") ? "" : "\n"}${line}\n`)
    })
  })

  const hasRef = (folder: string, ref: string) =>
    Effect.map(gitOr(folder, "rev-parse", "--verify", "--quiet", ref), (found) => found !== null)

  const exists = (path: string) =>
    Effect.promise(() =>
      stat(path).then(
        () => true,
        () => false,
      ),
    )
  /** Two branches may come down to the same word: each has its folder. */
  const freeFolder = Effect.fnUntraced(function* (root: string, branch: string) {
    const wanted = join(root, slugOf(branch) || "work")
    let folder = wanted
    for (let n = 2; yield* exists(folder); n += 1) folder = `${wanted}-${n}`
    return folder
  })
  /** The copies of a repository, without the folder I work in. */
  const copiesOf = Effect.fnUntraced(function* ({ path }: Workspace) {
    const own = yield* attempt(() => realpath(path))
    return (yield* worktreesOf(path)).filter((one) => !one.isMain && one.path !== own)
  })
  const changedIn = (folder: string) =>
    Effect.map(gitOr(folder, "status", "--porcelain"), (text) =>
      text === null || text === "" ? 0 : text.split("\n").length,
    )
  /** Brings a branch to what was fetched, when nothing of mine is in the way. */
  const catchUp = Effect.fnUntraced(function* (folder: string, branch: string) {
    if ((yield* changedIn(folder)) > 0) return
    yield* gitOr(folder, "merge", "--ff-only", "--quiet", `refs/remotes/origin/${branch}`)
  })

  /** A branch nothing has yet, and its folder. */
  const freeName = Effect.fnUntraced(function* (
    workspace: Workspace,
    root: string,
    wanted: string,
  ) {
    for (let n = 1; ; n += 1) {
      const branch = n === 1 ? wanted : `${wanted}-${n}`
      if (!(yield* hasRef(workspace.path, `refs/heads/${branch}`))) {
        return { branch, folder: yield* freeFolder(root, branch) }
      }
    }
  })

  const enter = Effect.fn("workspaces.enter")(
    function* (
      workspace: Workspace | null,
      wanted: RunPlace,
      subject: { readonly name: string; readonly item: WorkItem | null },
    ): Effect.fn.Return<Station, Failure> {
      if (workspace === null || wanted === "none") {
        const folder = join(scratchFolder, randomUUID())
        yield* attempt(() => mkdir(folder, { recursive: true }))
        // Its workspace, if it has one, is only what it is about.
        return { workspace, folder, branch: null }
      }
      if (!workspace.available) {
        return yield* Failure.of(`The folder of ${workspace.name} is gone: ${workspace.path}`)
      }
      const checkout = subject.item?.checkout
      const branch = branchIn(workspace, subject.item)
      const place = placeIn(wanted, workspace, branch)
      if (place === "folder") {
        return {
          workspace,
          folder: workspace.path,
          branch: yield* gitOr(workspace.path, "symbolic-ref", "--short", "HEAD"),
        }
      }
      for (const name of [branch, checkout?.branch ?? null]) {
        // It comes from a service: git must not take it for an option or for two branches.
        if (
          name !== null &&
          (yield* gitOr(".", "check-ref-format", `refs/heads/${name}`)) === null
        ) {
          return yield* Failure.of(`"${name}" cannot be the name of a branch.`)
        }
      }
      const root = yield* rootOf(workspace)
      yield* exclude(workspace, root)
      if (branch !== null) {
        yield* gitOr(workspace.path, "fetch", "--", "origin", branch)
      }
      // One whose folder was deleted by hand keeps its branch from any other.
      yield* gitOr(workspace.path, "worktree", "prune")
      const out = yield* worktreesOf(workspace.path)
      const copies = yield* copiesOf(workspace)
      // Out in the folder I work in, a branch cannot be out elsewhere: the run has one made from it.
      const isMine = out.some(
        (one) => one.branch === branch && !copies.some(({ path }) => path === one.path),
      )
      if (place === "branch" && branch !== null && !isMine) {
        const already = copies.find((one) => one.branch === branch)
        if (already !== undefined) {
          yield* catchUp(already.path, branch)
          return { workspace, folder: already.path, branch }
        }
        const folder = yield* freeFolder(root, branch)
        if (yield* hasRef(workspace.path, `refs/heads/${branch}`)) {
          yield* git(workspace.path, "worktree", "add", "--", folder, branch)
          yield* catchUp(folder, branch)
        } else {
          const from = `refs/remotes/origin/${branch}`
          if (!(yield* hasRef(workspace.path, from))) {
            return yield* Failure.of(`${workspace.name} has no branch "${branch}".`)
          }
          yield* git(workspace.path, "worktree", "add", "--track", "-b", branch, folder, from)
        }
        return { workspace, folder, branch }
      }
      const { branches } = yield* settings
      const given = branch === null ? (checkout?.branch ?? null) : null
      const free = yield* freeName(
        workspace,
        root,
        given ?? `${branches}${slugOf(subject.item?.title ?? subject.name) || "work"}`,
      )
      const base = branch ?? workspace.defaultBranch
      if (base !== null && branch === null) {
        yield* gitOr(workspace.path, "fetch", "--", "origin", base)
      }
      const from = base === null ? null : `refs/remotes/origin/${base}`
      const start =
        from !== null && (yield* hasRef(workspace.path, from))
          ? [from]
          : base === null
            ? []
            : [base]
      yield* git(
        workspace.path,
        ...["worktree", "add", "--no-track", "-b", free.branch, free.folder, ...start],
      )
      return { workspace, ...free }
    },
    (entered, workspace) => (workspace === null ? entered : inTurn(workspace.path)(entered)),
  )

  const worktrees = Effect.fnUntraced(function* (id: string) {
    const workspace = yield* find(id)
    if (workspace.kind === "folder") return []
    return yield* Effect.forEach(
      yield* copiesOf(workspace),
      ({ path, branch }) =>
        Effect.map(changedIn(path), (changed): Worktree => ({ path, branch, changed })),
      { concurrency: 4 },
    )
  })

  return {
    all,
    find,
    of,
    enter,
    /** Gives back the folder of what worked in none, unless it left something there. */
    leave: ({ folder }: Station) =>
      relative(scratchFolder, folder).startsWith("..")
        ? Effect.void
        : Effect.ignore(attempt(() => rmdir(folder))),
    worktrees,
    removeWorktree: Effect.fnUntraced(function* (id: string, path: string, force: boolean) {
      const workspace = yield* find(id)
      // Only one of its own: a path from the page is never deleted on its word.
      if (!(yield* copiesOf(workspace)).some((one) => one.path === path)) {
        return yield* Failure.of(`${path} is no worktree of ${workspace.name}.`)
      }
      yield* git(workspace.path, "worktree", "remove", ...(force ? ["--force"] : []), "--", path)
      yield* changes.publish
    }),
    add: Effect.fnUntraced(function* (given: string) {
      const path = yield* attempt(() => realpath(resolve(projectFolder, expanded(given))))
      if (!(yield* attempt(() => stat(path))).isDirectory()) {
        return yield* Failure.of(`${path} is not a folder.`)
      }
      const already = (yield* all).find((one) => one.path === path)
      if (already !== undefined) return already.id
      let id = ""
      yield* update((list) => {
        const added = keptAt(path, list)
        id = added.id
        return [...list, added]
      })
      return id
    }),
    change: Effect.fnUntraced(function* (
      id: string,
      was: string,
      next: Pick<Kept, "name" | "rules">,
    ) {
      const { name, version } = yield* find(id)
      if (version !== was) {
        return yield* Failure.of(`${name} changed since it was read: look at it again first.`)
      }
      yield* update((list) =>
        list.map((one) =>
          one.id === id ? { ...one, ...next, name: next.name.trim() || name } : one,
        ),
      )
    }),
    trust: Effect.fnUntraced(function* (id: string, trusted: boolean) {
      yield* find(id)
      yield* update((list) => list.map((one) => (one.id === id ? { ...one, trusted } : one)))
    }),
    addRule: (id: string, rule: WorkspaceRule) => {
      const isSame = (other: WorkspaceRule) => JSON.stringify(other) === JSON.stringify(rule)
      return update((list) =>
        list.map((one) =>
          one.id === id && !one.rules.some(isSame) ? { ...one, rules: [...one.rules, rule] } : one,
        ),
      )
    },
    remove: Effect.fnUntraced(function* (id: string) {
      yield* find(id)
      yield* update((list) => list.filter((one) => one.id !== id))
    }),
    folders: Effect.fnUntraced(function* (given: string) {
      const path = resolve(projectFolder, expanded(given) || homedir())
      const entries = yield* attempt(() => readdir(path, { withFileTypes: true }))
      const names = entries
        .filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
        .map(({ name }) => name)
        .toSorted((a, b) => a.localeCompare(b))
      const folders = yield* Effect.promise(() =>
        Promise.all(
          names.map(async (name) => ({
            name,
            repository: await stat(join(path, name, ".git")).then(
              () => true,
              () => false,
            ),
          })),
        ),
      )
      return { path, folders }
    }),
  }
})
export type Workspaces = Effect.Success<ReturnType<typeof makeWorkspaces>>
