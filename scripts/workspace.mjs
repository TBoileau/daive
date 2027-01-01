import { execFileSync } from "node:child_process"
import { globSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"

const KINDS = ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"]

/** The packages of `pnpm-workspace.yaml`, with what each one declares. */
export const readWorkspace = (root) => {
  const yaml = readFileSync(join(root, "pnpm-workspace.yaml"), "utf8")
  const list = /^packages:\n((?: +- .+\n)+)/m.exec(yaml)?.[1] ?? ""
  const globs = [...list.matchAll(/- ["']?([^"'\n]+)["']?/g)].map((found) => found[1])
  return globs
    .flatMap((glob) => globSync(`${glob}/package.json`, { cwd: root }))
    .map((path) => {
      const manifest = JSON.parse(readFileSync(join(root, path), "utf8"))
      return {
        name: manifest.name,
        folder: dirname(path),
        needs: KINDS.flatMap((kind) => Object.keys(manifest[kind] ?? {})),
        scripts: Object.keys(manifest.scripts ?? {}),
      }
    })
    .sort((a, b) => a.name.localeCompare(b.name))
}

const SOURCE = /\.(?:[cm]?[jt]sx?|css|mdx)$/

/** The source files of the packages, those git follows or would. */
export const readSources = (root, packages) =>
  execFileSync(
    "git",
    [
      "ls-files",
      "-z",
      "--cached",
      "--others",
      "--exclude-standard",
      ...packages.map((p) => p.folder),
    ],
    { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  )
    .split("\0")
    .filter((path) => SOURCE.test(path))
    .flatMap((path) => {
      try {
        return [{ path, text: readFileSync(join(root, path), "utf8") }]
      } catch {
        // Deleted, not committed yet.
        return []
      }
    })
