import { createHash, randomUUID } from "node:crypto"
import { constants } from "node:fs"
import {
  access,
  chmod,
  lstat,
  mkdir,
  open,
  readdir,
  realpath,
  rename,
  rm,
  writeFile,
} from "node:fs/promises"
import { basename, dirname, join, sep } from "node:path"
import { Failure } from "@daive/sdk/plugin"
import type { SkillFile } from "../shared/skill.ts"

/** The largest file a page edits. */
const LARGEST = 256 * 1024
/** How much of a folder is shown: a skill is a few files. */
const MOST_FILES = 300
const DEEPEST = 6

export type Read =
  | {
      readonly kind: "text"
      readonly size: number
      readonly content: string
      readonly version: string
    }
  | { readonly kind: "binary" | "large"; readonly size: number }

const codeOf = (error: unknown) => (error as NodeJS.ErrnoException).code

/** `null` for what is not there. */
const orNull = <A>(asked: Promise<A>): Promise<A | null> =>
  asked.catch((error) => {
    if (codeOf(error) === "ENOENT" || codeOf(error) === "ENOTDIR") return null
    throw error
  })

export const realPath = (path: string) => orNull(realpath(path))

export const isInside = (path: string, folder: string) =>
  path === folder || path.startsWith(folder.endsWith(sep) ? folder : folder + sep)

const versionOf = (content: string) => createHash("sha256").update(content).digest("hex")

/** `null` when there is none. A link is refused: what it leads to is not of the folder it is in. */
export const readText = async (file: string): Promise<Read | null> => {
  const opened = await orNull(
    // Without waiting: to open a pipe would last until something writes in it.
    open(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK),
  ).catch((error) => {
    throw codeOf(error) === "ELOOP" ? Failure.of(`${file} is a link: it is not followed.`) : error
  })
  if (opened === null) return null
  try {
    const info = await opened.stat()
    if (!info.isFile()) throw Failure.of(`${file} is not a file.`)
    if (info.size > LARGEST) return { kind: "large", size: info.size }
    const bytes = await opened.readFile()
    try {
      const content = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes)
      if (content.includes("\0")) return { kind: "binary", size: info.size }
      return { kind: "text", size: info.size, content, version: versionOf(content) }
    } catch {
      return { kind: "binary", size: info.size }
    }
  } finally {
    await opened.close()
  }
}

/**
 * The folder at `parts` under `root`, one step after the other, so that no link on the way leads
 * out of it. `make`: those that are not there are made.
 */
export const stepInto = async (root: string, parts: ReadonlyArray<string>, make = false) => {
  let at = root
  for (const part of parts) {
    at = join(at, part)
    const info = await orNull(lstat(at))
    if (info === null && make) await mkdir(at)
    else if (info === null) throw Failure.of(`There is no ${at}.`)
    else if (!info.isDirectory()) throw Failure.of(`${at} is not a folder of its own.`)
  }
  return at
}

/** Whole or not at all, over the version `was`; `null` for a new file, which replaces nothing. */
export const writeOver = async (file: string, content: string, was: string | null) => {
  if (Buffer.byteLength(content) > LARGEST) {
    throw Failure.of(`${basename(file)} would be too large to be edited here.`)
  }
  if (was === null) {
    await writeFile(file, content, { flag: "wx" }).catch((error) => {
      throw codeOf(error) === "EEXIST" ? Failure.of(`There is already ${file}.`) : error
    })
    return
  }
  // To take its place asks nothing of the file itself.
  await access(file, constants.W_OK)
  // Under a name nobody can have put a link at.
  const next = join(dirname(file), `.${basename(file)}.${randomUUID()}`)
  try {
    await writeFile(next, content, { flag: "wx" })
    // A script stays one that can be run.
    await chmod(next, (await lstat(file)).mode & 0o777)
    // As late as can be: what someone writes after this is lost.
    const now = await readText(file)
    if (now?.kind !== "text" || now.version !== was) {
      throw Failure.of(`${file} changed since it was read: look at it again first.`)
    }
    await rename(next, file)
  } catch (error) {
    await rm(next, { force: true })
    throw error
  }
}

/** Every file under `folder`, without the hidden ones and what a package manager installs. */
export const filesIn = async (folder: string) => {
  const files: Array<SkillFile> = []
  let more = false
  const walk = async (path: string, depth: number): Promise<void> => {
    const entries = await readdir(join(folder, path), { withFileTypes: true })
    for (const entry of entries.toSorted((a, b) => a.name.localeCompare(b.name))) {
      if (entry.name.startsWith(".") || entry.name === "node_modules") continue
      const file = path === "" ? entry.name : `${path}/${entry.name}`
      if (files.length >= MOST_FILES || depth > DEEPEST) {
        more = true
        return
      }
      if (entry.isDirectory()) {
        await walk(file, depth + 1)
        continue
      }
      // It may go between the list and this.
      const info = await orNull(lstat(join(folder, file)))
      if (info === null) continue
      files.push({
        ...{ path: file, size: info.size, changedAt: info.mtimeMs },
        link: info.isSymbolicLink(),
      })
    }
  }
  await walk("", 1)
  return { files, more }
}
