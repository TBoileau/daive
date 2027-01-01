import { lstat, mkdir, readdir, rm, rmdir } from "node:fs/promises"
import { basename, dirname, join } from "node:path"
import { Failure, type FileProblems } from "@daive/sdk/plugin"
import { ClaudeFolders } from "@daive/sdk/server"
import { Effect, Semaphore } from "effect"
import { isReadOnly, SKILL_FILE, type Skill, type SkillPlace } from "../shared/skill.ts"
import { claudePluginsIn } from "./claudePlugins.ts"
import { filesIn, isInside, readText, realPath, stepInto, writeOver } from "./disk.ts"
import {
  descriptionOf,
  instructionsOf,
  newSkill,
  partsOf,
  withDescription,
  withInstructions,
} from "./frontMatter.ts"

const attempt = <A>(run: () => Promise<A>) => Effect.tryPromise({ try: run, catch: Failure.from })

/** A place, and where it is on the disk. */
interface Site {
  readonly place: SkillPlace
  /** Nothing is read out of it; my own folder may hold links to where I keep my skills. */
  readonly folder: string
  /** From `folder`: where skills are, or a skill itself. */
  readonly skills: ReadonlyArray<string>
}

interface Found {
  readonly skill: Skill
  /** Where it is listed: a link, maybe. */
  readonly entry: string
  /** Where it is. */
  readonly folder: string
  readonly content: string
  readonly version: string
}

/** Where `path` is, links followed; `null` when it is not there. */
const placed = async ({ place, folder }: Site, path: string) => {
  const real = await realPath(path)
  if (real === null || place.kind === "mine") return real
  if (!isInside(real, (await realPath(folder)) ?? folder)) {
    throw Failure.of(`It is a link that leads out of ${folder}: it is not followed.`)
  }
  return real
}

/** The skill at `entry`; `null` when it is not one. */
const skillAt = async (site: Site, entry: string): Promise<Found | null> => {
  const folder = await placed(site, entry)
  if (folder === null) return null
  const read = await readText(join(folder, SKILL_FILE))
  if (read === null) return null
  if (read.kind !== "text") throw Failure.of(`${SKILL_FILE} is not a text that can be shown.`)
  const { place } = site
  const name = basename(entry)
  return {
    ...{ entry, folder, content: read.content, version: read.version },
    skill: {
      id: `${place.id}/${name}`,
      ...{ place, name },
      command: place.kind === "plugin" ? `/${place.name}:${name}` : `/${name}`,
      description: descriptionOf(read.content),
    },
  }
}

/** The skills Claude Code reads on this computer, each in its folder. */
export const makeSkills = Effect.fn("makeSkills")(function* () {
  const claude = yield* ClaudeFolders
  const writing = yield* Semaphore.make(1)

  const sites = Effect.gen(function* () {
    const workspaces = yield* claude.workspaces
    const plugins = yield* attempt(() =>
      claudePluginsIn(
        claude.mine,
        workspaces.map(({ path }) => path),
      ),
    )
    const all: ReadonlyArray<Site> = [
      { place: { id: "mine", kind: "mine", name: "" }, folder: claude.mine, skills: ["skills"] },
      ...workspaces
        // My home as a workspace: what is there is mine already.
        .filter(({ path }) => join(path, ".claude") !== claude.mine)
        .map(({ id, name, path }) => ({
          place: { id: `workspace:${id}`, kind: "workspace" as const, name },
          folder: path,
          skills: [".claude/skills"],
        })),
      ...plugins.map(({ id, name, folder, skills }) => ({
        place: { id: `plugin:${id}`, kind: "plugin" as const, name },
        ...{ folder, skills },
      })),
    ]
    return all
  })

  const lookIn = async (site: Site) => {
    const found = new Map<string, Found>()
    const problems: Array<FileProblems[number]> = []
    const attemptAt = async <A>(file: string, look: () => Promise<A>) =>
      look().catch((error) => {
        problems.push({ file, problem: Failure.from(error).reason })
        return null
      })
    for (const path of site.skills) {
      const root = join(site.folder, path)
      const isOne = await attemptAt(root, async () => {
        // The manifest of a plugin may name its skills one by one.
        const one = site.place.kind === "plugin" ? await skillAt(site, root) : null
        if (one !== null) found.set(one.skill.id, one)
        return one !== null || (await placed(site, root)) === null
      })
      if (isOne !== false) continue
      const names = (await attemptAt(root, () => readdir(root))) ?? []
      const entries = names.filter((name) => !name.startsWith(".")).map((name) => join(root, name))
      const read = await Promise.all(
        entries.map((entry) => attemptAt(entry, () => skillAt(site, entry))),
      )
      for (const one of read) if (one !== null) found.set(one.skill.id, one)
    }
    return { found: [...found.values()], problems }
  }

  const all = Effect.gen(function* () {
    const places = yield* sites
    const seen = yield* attempt(() => Promise.all(places.map(lookIn)))
    return {
      found: seen
        .flatMap(({ found }) => found)
        .toSorted((a, b) => a.skill.name.localeCompare(b.skill.name)),
      places: places.map(({ place }) => place).filter(({ kind }) => kind !== "plugin"),
      problems: seen.flatMap(({ problems }) => problems),
    }
  })

  /** One of those that are listed: what a page or Claude asks for is never made into a path. */
  const find = Effect.fnUntraced(function* (id: string) {
    const site = (yield* sites).find(({ place }) => place.id === id.slice(0, id.lastIndexOf("/")))
    const there = site === undefined ? [] : (yield* attempt(() => lookIn(site))).found
    const found = there.find(({ skill }) => skill.id === id)
    return found === undefined ? yield* Failure.of(`There is no skill "${id}".`) : found
  })
  const findMine = Effect.fnUntraced(function* (id: string) {
    const found = yield* find(id)
    return isReadOnly(found.skill)
      ? yield* Failure.of(
          `${found.skill.command} is of a plugin of Claude Code: its next version would replace what is written there.`,
        )
      : found
  })

  /** The folder of the skills of a place, made when it has none yet. */
  const rootOf = async (site: Site) => {
    const [path = ""] = site.skills
    const there = await placed(site, join(site.folder, path))
    if (there !== null) return there
    await mkdir(site.folder, { recursive: true })
    return stepInto((await realPath(site.folder)) ?? site.folder, path.split("/"), true)
  }
  const fileIn = async (folder: string, path: string, make = false) => {
    const parts = path.split("/")
    return join(await stepInto(folder, parts.slice(0, -1), make), parts.at(-1) ?? "")
  }

  return {
    all,
    /** What tells that a skill of mine or of a workspace changed, one of its files included. */
    mark: Effect.gen(function* () {
      const { found, problems } = yield* all
      const files = yield* Effect.forEach(
        found.filter(({ skill }) => !isReadOnly(skill)),
        ({ folder }) =>
          Effect.orElseSucceed(
            attempt(() => filesIn(folder)),
            () => null,
          ),
        { concurrency: 8 },
      )
      return JSON.stringify([found.map(({ skill, version }) => [skill, version]), problems, files])
    }),
    read: Effect.fnUntraced(function* (id: string) {
      const { skill, entry, folder, content, version } = yield* find(id)
      const { files, more } = yield* attempt(() => filesIn(folder))
      const linked = (yield* attempt(() => lstat(entry))).isSymbolicLink()
      return {
        ...{ skill, folder, linked, version, more },
        frontMatter: partsOf(content).yaml,
        instructions: instructionsOf(content),
        files: files.filter(({ path }) => path !== SKILL_FILE),
        count: files.length,
      }
    }),
    create: Effect.fnUntraced(function* (
      given: { readonly place: string; readonly name: string } & Record<
        "description" | "instructions",
        string
      >,
    ) {
      const site = (yield* sites).find(({ place }) => place.id === given.place)
      if (site === undefined || site.place.kind === "plugin") {
        return yield* Failure.of(`No skill can be created in "${given.place}".`)
      }
      yield* attempt(async () => {
        const folder = join(await rootOf(site), given.name)
        await mkdir(folder).catch((error) => {
          throw error.code === "EEXIST" ? Failure.of(`There is already ${folder}.`) : error
        })
        const content = newSkill(given.name, given.description, given.instructions)
        await writeOver(join(folder, SKILL_FILE), content, null).catch(async (error) => {
          await rmdir(folder)
          throw error
        })
      })
      return `${site.place.id}/${given.name}`
    }, writing.withPermit),
    save: Effect.fnUntraced(function* (
      id: string,
      was: string,
      next: { readonly description?: string; readonly instructions?: string },
    ) {
      const { folder, content, version } = yield* findMine(id)
      const file = join(folder, SKILL_FILE)
      if (version !== was) {
        return yield* Failure.of(`${file} changed since it was read: look at it again first.`)
      }
      const described =
        next.description === undefined ? content : withDescription(content, next.description)
      if (described === null) {
        return yield* Failure.of(
          `The front matter of ${file} is written in a way that cannot be changed here without losing something: change it in an editor.`,
        )
      }
      const written =
        next.instructions === undefined ? described : withInstructions(described, next.instructions)
      if (written !== content) yield* attempt(() => writeOver(file, written, was))
    }, writing.withPermit),
    remove: Effect.fnUntraced(function* (id: string, known: { folder: string; files: number }) {
      const { entry, folder } = yield* findMine(id)
      const { files } = yield* attempt(() => filesIn(folder))
      if (folder !== known.folder || files.length !== known.files) {
        return yield* Failure.of(
          `It is now ${files.length} files in ${folder}: look at it again first.`,
        )
      }
      // Of a link, `rm` takes the link alone.
      yield* attempt(() => rm(entry, { recursive: true }))
    }, writing.withPermit),
    readFile: Effect.fnUntraced(function* (id: string, path: string) {
      const { folder } = yield* find(id)
      const read = yield* attempt(async () => readText(await fileIn(folder, path)))
      if (read === null) return yield* Failure.of(`There is no ${path} in ${id}.`)
      const { size } = read
      return read.kind === "text"
        ? { size, text: { content: read.content, version: read.version }, unshown: null }
        : { size, text: null, unshown: read.kind }
    }),
    saveFile: Effect.fnUntraced(function* (
      id: string,
      path: string,
      content: string,
      was: string | null,
    ) {
      const { folder } = yield* findMine(id)
      yield* attempt(async () => writeOver(await fileIn(folder, path, was === null), content, was))
    }, writing.withPermit),
    removeFile: Effect.fnUntraced(function* (id: string, path: string, size: number) {
      const { folder } = yield* findMine(id)
      yield* attempt(async () => {
        const file = await fileIn(folder, path)
        if ((await lstat(file)).size !== size) {
          throw Failure.of(`${file} changed since it was read: look at it again first.`)
        }
        await rm(file)
        // A folder git would not keep either.
        for (let at = dirname(file); at !== folder; at = dirname(at)) {
          if (
            !(await rmdir(at).then(
              () => true,
              () => false,
            ))
          )
            break
        }
      })
    }, writing.withPermit),
  }
})
