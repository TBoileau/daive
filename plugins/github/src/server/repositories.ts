import { execFile } from "node:child_process"
import { promisify } from "node:util"
import { Failure } from "@daive/sdk/plugin"
import { Effect } from "effect"

export const SOURCE = "github"

export interface Repository {
  readonly owner: string
  readonly name: string
}

export const nameOf = ({ owner, name }: Repository) => `${owner}/${name}`

/** The id of a repository in the contracts: `github:acme/api`. */
export const placeOf = (repository: Repository) => `${SOURCE}:${nameOf(repository)}`

/** The repository of `github:acme/api`. */
export const repositoryOf = (place: string): Repository => {
  const [owner = "", name = ""] = ownId(place).split("/")
  return { owner, name }
}

/** An id as GitHub knows it, without the name of the source. */
export const ownId = (id: string) => id.slice(SOURCE.length + 1)

const NAMED = /^([\w.-]+)\/([\w.-]+)$/

/** "acme/api, acme/web", or why it cannot be read. */
export const repositoriesIn = Effect.fnUntraced(function* (given: string) {
  const names = given
    .split(",")
    .map((name) => name.trim())
    .filter((name) => name !== "")
  return yield* Effect.forEach(names, (name) => {
    const [, owner, repository] = NAMED.exec(name) ?? []
    return owner === undefined || repository === undefined
      ? Effect.fail(Failure.of(`"${name}" is not a repository: write owner/name.`))
      : Effect.succeed({ owner, name: repository })
  })
})

/** The repository of GitHub at an address `git` clones from. */
export const repositoryAt = (address: string): Repository | null => {
  const [, owner, name] =
    /github\.com[:/]([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/.exec(address.trim()) ?? []
  return owner === undefined || name === undefined ? null : { owner, name }
}

/** Where the project is cloned from: `git` knows it in a worktree or a folder of a clone too. */
const originOf = (projectFolder: string) =>
  Effect.promise(() =>
    promisify(execFile)("git", ["-C", projectFolder, "config", "--get", "remote.origin.url"]).then(
      ({ stdout }) => repositoryAt(stdout),
      () => null,
    ),
  )

/** The repositories that were chosen, else the one the project is cloned from. */
export const followed = Effect.fnUntraced(function* (chosen: string, projectFolder: string) {
  const named = yield* repositoriesIn(chosen)
  if (named.length > 0) return named
  const origin = yield* originOf(projectFolder)
  return origin === null
    ? yield* Failure.of("This project is not cloned from GitHub: name its repositories.")
    : [origin]
})
