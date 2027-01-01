import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { Failure } from "@daive/sdk/plugin"
import { Effect } from "effect"

export const SOURCE = "github"

export interface Repository {
  readonly owner: string
  readonly name: string
}

/** The id of a repository in the contracts: `github:acme/api`. */
export const placeOf = ({ owner, name }: Repository) => `${SOURCE}:${owner}/${name}`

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

const ORIGIN =
  /\[remote "origin"\][^[]*?\burl\s*=\s*\S*github\.com[:/]([\w.-]+)\/([\w.-]+?)(?:\.git)?\s/

/** The repository of GitHub that a git config says the project is cloned from. */
export const originIn = (config: string): Repository | null => {
  const [, owner, name] = ORIGIN.exec(`${config}\n`) ?? []
  return owner === undefined || name === undefined ? null : { owner, name }
}

/** The repositories that were chosen, else the one the project is cloned from. */
export const followed = Effect.fnUntraced(function* (chosen: string, projectFolder: string) {
  const named = yield* repositoriesIn(chosen)
  if (named.length > 0) return named
  const origin = yield* Effect.promise(() =>
    readFile(join(projectFolder, ".git/config"), "utf8").then(originIn, () => null),
  )
  return origin === null
    ? yield* Failure.of("This project is not cloned from GitHub: name its repositories.")
    : [origin]
})
