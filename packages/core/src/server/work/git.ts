import { execFile } from "node:child_process"
import { Failure } from "@daive/sdk/plugin"
import { withoutCredentials } from "@daive/sdk/work"
import { Effect } from "effect"

/** What talks to a remote or writes a whole tree takes its time; the others answer at once. */
const LONG = ["fetch", "worktree"]
const limitOf = ([command = ""]: ReadonlyArray<string>) =>
  (LONG.includes(command) ? 15 : 1) * 60_000

/** Runs git in `folder`, and gives what it wrote. It asks nobody for a password. */
export const git = (folder: string, ...args: ReadonlyArray<string>) =>
  Effect.callback<string, Failure>((resume, signal) => {
    execFile(
      "git",
      ["-C", folder, ...args],
      {
        signal,
        maxBuffer: 16 * 1024 * 1024,
        timeout: limitOf(args),
        // Another command for ssh would take the place of the one the person set up.
        env: {
          ...process.env,
          ...{ GIT_TERMINAL_PROMPT: "0", SSH_ASKPASS: "false", SSH_ASKPASS_REQUIRE: "force" },
        },
      },
      (error, stdout, stderr) =>
        resume(
          error === null
            ? Effect.succeed(stdout.trimEnd())
            : Effect.fail(
                Failure.of(
                  error.killed === true
                    ? `git ${args[0]} took too long, and was stopped.`
                    : stderr.trim() || error.message,
                ),
              ),
        ),
    )
  })

/** What git says, or `null` when it cannot. */
export const gitOr = (folder: string, ...args: ReadonlyArray<string>) =>
  Effect.orElseSucceed(git(folder, ...args), () => null)

/** What git knows of a folder that is the root of a repository; `null` for any other folder. */
export const repositoryAt = Effect.fn("repositoryAt")(function* (folder: string) {
  // A folder inside of a repository is a folder: a worktree of it would hold more than it.
  if ((yield* gitOr(folder, "rev-parse", "--show-prefix")) !== "") return null
  const [remote, head, current] = yield* Effect.all(
    [
      gitOr(folder, "remote", "get-url", "origin"),
      gitOr(folder, "symbolic-ref", "--short", "refs/remotes/origin/HEAD"),
      gitOr(folder, "symbolic-ref", "--short", "HEAD"),
    ],
    { concurrency: "unbounded" },
  )
  return {
    remote: remote === null ? null : withoutCredentials(remote),
    defaultBranch: head?.replace(/^origin\//, "") ?? current,
  }
})

export interface GitWorktree {
  readonly path: string
  /** `null` when it is on no branch. */
  readonly branch: string | null
  /** The repository itself, which the others are copies of. */
  readonly isMain: boolean
}

/** The worktrees of a repository. */
export const worktreesOf = (folder: string) =>
  Effect.map(git(folder, "worktree", "list", "--porcelain"), (text) =>
    text.split("\n\n").flatMap((block, index): ReadonlyArray<GitWorktree> => {
      const path = /^worktree (.+)$/m.exec(block)?.[1]
      // One whose folder is gone is no place to work in.
      if (path === undefined || /^(bare|prunable)/m.test(block)) return []
      return [
        {
          path,
          branch: /^branch refs\/heads\/(.+)$/m.exec(block)?.[1] ?? null,
          isMain: index === 0,
        },
      ]
    }),
  )
