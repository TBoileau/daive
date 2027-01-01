import { execFileSync } from "node:child_process"
import { appendFileSync, readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { affectedBy, lockChanges, problemsOf } from "./graph.mjs"
import { readSources, readWorkspace } from "./workspace.mjs"

/**
 * The packages a change touches, and those that depend on them: one job of the CI each.
 *
 *   node .github/scripts/affected.mjs                   since this branch left origin/main
 *   node .github/scripts/affected.mjs --since <commit>  since that commit; everything when it is not known
 *   node .github/scripts/affected.mjs --all             everything
 *
 * It first fails when a package uses another one without declaring it: the graph would lie.
 */

const ROOT = fileURLToPath(new URL("../..", import.meta.url))
const OPTIONS = { cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }
const git = (...args) => execFileSync("git", args, OPTIONS)
/** Nothing, and no word of git, when it fails. */
const attempt = (...args) => {
  try {
    return execFileSync("git", args, { ...OPTIONS, stdio: ["ignore", "pipe", "ignore"] })
  } catch {
    return null
  }
}

const packages = readWorkspace(ROOT)
const problems = problemsOf(packages, readSources(ROOT, packages))
if (problems.length > 0) {
  for (const problem of problems) console.error(`::error::${problem}`)
  process.exit(1)
}

const given = process.argv.indexOf("--since")
const since =
  given === -1 ? git("merge-base", "origin/main", "HEAD").trim() : process.argv[given + 1]
// A first push has no commit before it.
const known = Boolean(since) && attempt("cat-file", "-e", `${since}^{commit}`) !== null

const choose = () => {
  if (process.argv.includes("--all")) return { why: "--all", packages }
  if (!known) return { why: `commit ${since} is not known`, packages }
  // Not committed and new ones included.
  const files = [
    git("diff", "--name-only", "--no-renames", "-z", since),
    git("ls-files", "--others", "--exclude-standard", "-z"),
  ].flatMap((output) => output.split("\0").filter(Boolean))
  const lock = files.includes("pnpm-lock.yaml")
    ? lockChanges(
        attempt("show", `${since}:pnpm-lock.yaml`) ?? "",
        readFileSync(`${ROOT}pnpm-lock.yaml`, "utf8"),
      )
    : undefined
  return affectedBy(files, packages, lock)
}

const chosen = choose()
console.log(`Why: ${chosen.why}`)
console.log(`Packages: ${chosen.packages.map((one) => one.name).join(", ") || "none"}`)

if (process.env.GITHUB_OUTPUT !== undefined) {
  const jobs = chosen.packages.map(({ name, folder, scripts }) => ({
    name: name.replace(/^@daive\//, ""),
    package: name,
    folder,
    browser: scripts.includes("test:browser"),
  }))
  appendFileSync(
    process.env.GITHUB_OUTPUT,
    `jobs=${JSON.stringify(jobs)}\nany=${jobs.length > 0}\n`,
  )
}
