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

/** The repository at an address `git` clones from, when it is on `site`. */
export const repositoryAt = (address: string, site: string): Repository | null => {
  const [, host, owner, name] =
    /^(?:\w+:\/\/)?(?:[^@/]+@)?([\w.-]+)(?::\d+)?[:/]([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/.exec(
      address.trim(),
    ) ?? []
  return owner === undefined || name === undefined || host !== new URL(site).hostname
    ? null
    : { owner, name }
}

/** Where the project is cloned from: `git` knows it in a worktree or a folder of a clone too. */
const originOf = (projectFolder: string, site: string) =>
  Effect.promise(() =>
    promisify(execFile)("git", ["-C", projectFolder, "config", "--get", "remote.origin.url"]).then(
      ({ stdout }) => repositoryAt(stdout, site),
      () => null,
    ),
  )

/** The repositories that were chosen, as owner/name, else the one the project is cloned from. */
export const followed = Effect.fnUntraced(function* (
  { repositories, url }: { readonly repositories: ReadonlyArray<string>; readonly url: string },
  projectFolder: string,
) {
  if (repositories.length > 0) return repositories.map((one) => repositoryOf(`${SOURCE}:${one}`))
  const origin = yield* originOf(projectFolder, url)
  return origin === null
    ? yield* Failure.of("This project is not cloned from GitHub: name its repositories.")
    : [origin]
})
