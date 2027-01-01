import { posix } from "node:path"

/** At the root, and read by no package: nothing to prove. Anything else there runs everything. */
const SILENT = [/^[^/]+\.md$/, /^LICENSE$/, /^\.gitignore$/]

const holds = (folder, path) => path.startsWith(`${folder}/`)

/** `names`, and every package that needs one of them, from near or far. */
export const withDependents = (names, packages) => {
  const found = new Set(names)
  for (const name of found) {
    for (const one of packages) if (one.needs.includes(name)) found.add(one.name)
  }
  return packages.filter((one) => found.has(one.name))
}

/**
 * The packages to prove for a change of `files`. `lock` is what `lockChanges` says of the lockfile,
 * when it is one of them.
 */
export const affectedBy = (files, packages, lock) => {
  const touched = new Set()
  for (const file of files) {
    const owner = packages.find((one) => holds(one.folder, file))
    if (owner !== undefined) touched.add(owner.name)
    else if (file === "pnpm-lock.yaml" && lock !== undefined && !lock.all) {
      for (const one of packages) if (lock.folders.includes(one.folder)) touched.add(one.name)
    } else if (!SILENT.some((one) => one.test(file))) return { why: `${file} changed`, packages }
  }
  const names = [...touched]
  return {
    why: names.length === 0 ? "no package changed" : `${names.join(", ")} changed`,
    packages: withDependents(names, packages),
  }
}

/** The entries of each part of a lockfile: `importers` → `packages/ui` → its lines. */
const partsOf = (lockfile) => {
  const parts = new Map()
  let part = new Map()
  let entry = ""
  for (const line of lockfile.split("\n")) {
    if (/^\S/.test(line)) {
      part = new Map()
      parts.set(line.split(":")[0], part)
      entry = ""
      part.set(entry, line)
    } else if (/^ {2}\S/.test(line)) {
      const end = line.lastIndexOf(":", line.endsWith("{}") ? line.length - 3 : line.length)
      entry = line.slice(2, end).replace(/^'|'$/g, "")
      part.set(entry, line)
    } else if (line !== "") part.set(entry, `${part.get(entry)}\n${line}`)
  }
  return parts
}

/** Told by the importers too, with the version each one gets. */
const ELSEWHERE = new Set(["importers", "catalogs"])

/**
 * Who a change of the lockfile reaches: the folders whose own lines changed. What they install is
 * those lines, then the entries they lead to: as long as every entry kept says the same thing, the
 * other folders install the same. Else, everyone.
 */
export const lockChanges = (before, after) => {
  const [old, now] = [partsOf(before), partsOf(after)]
  for (const name of new Set([...old.keys(), ...now.keys()])) {
    if (ELSEWHERE.has(name)) continue
    const [was, is] = [old.get(name), now.get(name)]
    if (was === undefined || is === undefined) return { all: true, folders: [] }
    const shared = name === "packages" || name === "snapshots"
    for (const key of new Set([...was.keys(), ...is.keys()])) {
      const kept = was.has(key) && is.has(key)
      if (kept ? was.get(key) !== is.get(key) : !shared) return { all: true, folders: [] }
    }
  }
  const [was, is] = [old.get("importers") ?? new Map(), now.get("importers") ?? new Map()]
  const folders = [...is.keys()].filter((key) => was.get(key) !== is.get(key))
  // The tools of the root serve every package.
  return folders.includes(".") ? { all: true, folders: [] } : { all: false, folders }
}

const IMPORTS =
  /(?:\bfrom|\bimport|\bimport\(|\brequire\(|@import|@source|@reference|@plugin)\s*["']([^"'\n]+)["']/g

/** What makes the graph lie: another package reached without being declared, or through its folder. */
export const problemsOf = (packages, sources) => {
  const problems = []
  for (const { path, text } of sources) {
    const owner = packages.find((one) => holds(one.folder, path))
    if (owner === undefined) continue
    for (const [, target] of text.matchAll(IMPORTS)) {
      if (target.startsWith(".")) {
        const reached = posix.join(posix.dirname(path), target)
        const other = packages.find(
          (one) => one !== owner && (reached === one.folder || holds(one.folder, reached)),
        )
        if (other !== undefined) {
          problems.push(`${path} reaches into ${other.folder}: import ${other.name} instead`)
        }
        continue
      }
      const other = packages.find((one) => target === one.name || holds(one.name, target))
      if (other !== undefined && other !== owner && !owner.needs.includes(other.name)) {
        problems.push(`${path} imports ${other.name}: declare it in ${owner.folder}/package.json`)
      }
    }
  }
  for (const one of packages) {
    const around = packages.filter((other) => one.needs.includes(other.name))
    if (withDependents([one.name], packages).some((other) => around.includes(other))) {
      problems.push(`${one.name} depends on itself through another package`)
    }
  }
  return problems
}
