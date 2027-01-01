import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { Changes, ClaudeFolders } from "@daive/sdk/server"
import { pluginServices } from "@daive/sdk/testing"
import { assert, describe, it } from "@effect/vitest"
import { Effect, Layer } from "effect"
import { RpcTest } from "effect/rpc"
import { TestClock } from "effect/testing"
import { skills } from "../shared/plugin.ts"
import { answers } from "./index.ts"

const REVIEW = "---\nname: review\ndescription: Reviews\nmodel: opus # strong\n---\n\nLook.\n"

/** A Claude folder and a workspace, on the disk for the time of a test. */
const makeDisk = Effect.acquireRelease(
  Effect.sync(() => {
    const root = realpathSync(mkdtempSync(join(tmpdir(), "daive-skills-")))
    const write = (path: string, content: string | Buffer) => {
      mkdirSync(dirname(join(root, path)), { recursive: true })
      writeFileSync(join(root, path), content)
    }
    write("claude/skills/review/SKILL.md", REVIEW)
    write("api/README.md", "An API")
    write("secret/SKILL.md", "---\ndescription: Secret\n---\nKey")
    return {
      root,
      write,
      path: (path: string) => join(root, path),
      text: (path: string) => readFileSync(join(root, path), "utf8"),
      link: (to: string, path: string) => {
        mkdirSync(dirname(join(root, path)), { recursive: true })
        symlinkSync(join(root, to), join(root, path))
      },
    }
  }),
  ({ root }) => Effect.sync(() => rmSync(root, { recursive: true, force: true })),
)

const start = Effect.gen(function* () {
  const disk = yield* makeDisk
  const told = { times: 0 }
  const services = Layer.mergeAll(
    pluginServices("skills"),
    Layer.succeed(
      ClaudeFolders,
      ClaudeFolders.of({
        mine: disk.path("claude"),
        workspaces: Effect.succeed([{ id: "api", name: "API", path: disk.path("api") }]),
      }),
    ),
    Layer.succeed(
      Changes,
      Changes.of({
        publish: Effect.sync(() => {
          told.times += 1
        }),
      }),
    ),
  )
  const context = yield* Layer.build(answers().pipe(Layer.provide(services)))
  const ask = yield* Effect.provide(RpcTest.makeClient(skills.rpcs), context)
  return { disk, ask, told }
})

describe("the skills", () => {
  it.effect("are mine, those of a workspace and those of the plugins that are on", () =>
    Effect.gen(function* () {
      const { disk, ask } = yield* start
      disk.write("api/.claude/skills/deploy/SKILL.md", "Ship it.")
      disk.write("cache/tools/skills/check/SKILL.md", "Check.")
      disk.write("cache/tools/more/deep/plan/SKILL.md", "Plan.")
      disk.write(
        "cache/tools/.claude-plugin/plugin.json",
        JSON.stringify({ name: "kit", skills: ["./more/deep/plan"] }),
      )
      disk.write("cache/off/skills/never/SKILL.md", "No.")
      disk.write("cache/other/skills/never/SKILL.md", "No.")
      disk.write(
        "claude/plugins/installed_plugins.json",
        JSON.stringify({
          version: 2,
          plugins: {
            "tools@market": [{ scope: "user", installPath: disk.path("cache/tools") }],
            "off@market": [{ scope: "user", installPath: disk.path("cache/off") }],
            "other@market": [{ projectPath: "/elsewhere", installPath: disk.path("cache/other") }],
          },
        }),
      )
      disk.write(
        "claude/settings.json",
        JSON.stringify({ enabledPlugins: { "off@market": false } }),
      )
      const { skills: all, places } = yield* ask.ListSkills()
      assert.deepStrictEqual(
        all.map(({ id, command }) => [id, command]),
        [
          ["plugin:tools@market/check", "/kit:check"],
          ["workspace:api/deploy", "/deploy"],
          ["plugin:tools@market/plan", "/kit:plan"],
          ["mine/review", "/review"],
        ],
      )
      assert.deepStrictEqual(
        places.map(({ id }) => id),
        ["mine", "workspace:api"],
      )
      const { version } = yield* ask.ReadSkill({ id: "plugin:tools@market/check" })
      const theirs = { id: "plugin:tools@market/check" }
      yield* Effect.flip(ask.SaveSkill({ ...theirs, was: version, instructions: "Mine" }))
      yield* Effect.flip(ask.RemoveSkill({ ...theirs, folder: "", files: 1 }))
      yield* Effect.flip(ask.SaveSkillFile({ ...theirs, path: "a.md", content: "", was: null }))
      assert.strictEqual(disk.text("cache/tools/skills/check/SKILL.md"), "Check.")
    }).pipe(Effect.scoped),
  )

  it.effect("are written over what was read, and nothing else", () =>
    Effect.gen(function* () {
      const { disk, ask } = yield* start
      const id = "mine/review"
      const { version, instructions } = yield* ask.ReadSkill({ id })
      assert.strictEqual(instructions, "Look.\n")
      yield* ask.SaveSkill({ id, was: version, description: "Reviews: all" })
      const saved = REVIEW.replace("Reviews", '"Reviews: all"')
      assert.strictEqual(disk.text("claude/skills/review/SKILL.md"), saved)

      const refused = yield* Effect.flip(ask.SaveSkill({ id, was: version, instructions: "Lost" }))
      assert.include(refused.message, "changed since it was read")
      assert.strictEqual(disk.text("claude/skills/review/SKILL.md"), saved)
    }).pipe(Effect.scoped),
  )

  it.effect("are created and removed in their place", () =>
    Effect.gen(function* () {
      const { disk, ask } = yield* start
      const given = { name: "deploy", description: "Ships", instructions: "Ship it." }
      const id = yield* ask.CreateSkill({ place: "workspace:api", ...given })
      const file = "api/.claude/skills/deploy/SKILL.md"
      assert.strictEqual(
        disk.text(file),
        "---\nname: deploy\ndescription: Ships\n---\n\nShip it.\n",
      )
      yield* Effect.flip(ask.CreateSkill({ place: "workspace:api", ...given }))
      yield* Effect.flip(ask.CreateSkill({ place: "plugin:tools@market", ...given }))
      const { folder: at, count: files } = yield* ask.ReadSkill({ id })
      yield* Effect.flip(ask.RemoveSkill({ id, folder: at, files: files + 1 }))
      yield* ask.RemoveSkill({ id, folder: at, files })
      assert.isFalse(existsSync(disk.path("api/.claude/skills/deploy")))
    }).pipe(Effect.scoped),
  )

  it.effect("say when they change on the disk", () =>
    Effect.gen(function* () {
      const { disk, told } = yield* start
      const wait = Effect.promise(() => new Promise((done) => setTimeout(done, 100)))
      const later = TestClock.adjust("5 seconds").pipe(Effect.andThen(wait))
      yield* wait
      yield* later
      assert.strictEqual(told.times, 0)
      disk.write("claude/skills/review/notes.md", "New")
      yield* later
      assert.strictEqual(told.times, 1)
      disk.write("claude/skills/review/notes.md", "Now")
      yield* later
      assert.strictEqual(told.times, 2)
    }).pipe(Effect.scoped),
  )
})

describe("the files of a skill", () => {
  const id = "mine/review"

  it.effect("are read, written and removed", () =>
    Effect.gen(function* () {
      const { disk, ask } = yield* start
      const path = "scripts/check.sh"
      yield* ask.SaveSkillFile({ id, path, content: "echo 1\n", was: null })
      yield* Effect.flip(ask.SaveSkillFile({ id, path, content: "", was: null }))
      const file = disk.path("claude/skills/review/scripts/check.sh")
      chmodSync(file, 0o755)
      const was = (yield* ask.ReadSkillFile({ id, path })).text?.version ?? ""
      yield* ask.SaveSkillFile({ id, path, content: "echo 2\n", was })
      assert.strictEqual(statSync(file).mode & 0o777, 0o755)
      yield* Effect.flip(ask.SaveSkillFile({ id, path, content: "echo 3\n", was }))
      assert.strictEqual(readFileSync(file, "utf8"), "echo 2\n")
      const [listed] = (yield* ask.ReadSkill({ id })).files
      assert.deepInclude(listed, { path, size: 7, link: false })
      yield* Effect.flip(ask.RemoveSkillFile({ id, path, size: 6 }))
      yield* ask.RemoveSkillFile({ id, path, size: 7 })
      assert.deepStrictEqual((yield* ask.ReadSkill({ id })).files, [])
    }).pipe(Effect.scoped),
  )

  it.effect("that are not text, or are too large, are neither shown nor written", () =>
    Effect.gen(function* () {
      const { disk, ask } = yield* start
      disk.write("claude/skills/review/logo.png", Buffer.from([0x89, 0x50, 0, 1]))
      disk.write("claude/skills/review/latin.txt", Buffer.from([0x63, 0xe9]))
      disk.write("claude/skills/review/big.txt", "a".repeat(300_000))
      for (const [path, unshown] of [
        ["logo.png", "binary"],
        ["latin.txt", "binary"],
        ["big.txt", "large"],
      ] as const) {
        assert.deepInclude(yield* ask.ReadSkillFile({ id, path }), { text: null, unshown })
        yield* Effect.flip(ask.SaveSkillFile({ id, path, content: "", was: "" }))
      }
      assert.strictEqual(statSync(disk.path("claude/skills/review/big.txt")).size, 300_000)
    }).pipe(Effect.scoped),
  )

  it.effect("never lead out of its folder", () =>
    Effect.gen(function* () {
      const { disk, ask } = yield* start
      disk.link("secret", "claude/skills/review/out")
      disk.link("secret/SKILL.md", "claude/skills/review/key.md")
      disk.link("nowhere.md", "claude/skills/review/made.md")
      const named = [
        "../review2/a",
        "a/../../b",
        "/etc/hosts",
        "a//b",
        ".env",
        "a\\..\\b",
        "skill.md",
        "ſkill.md",
      ]
      const linked = ["out/SKILL.md", "out/new.md", "key.md", "made.md"]
      const tried = (path: string) =>
        Effect.all(
          [
            ask.ReadSkillFile({ id, path }),
            ask.SaveSkillFile({ id, path, content: "x", was: null }),
            ask.SaveSkillFile({ id, path, content: "x", was: "x" }),
          ].map((asked) => Effect.exit(asked)),
        )
      for (const path of [...named, ...linked]) {
        for (const exit of yield* tried(path)) assert.strictEqual(exit._tag, "Failure", path)
      }
      assert.strictEqual(disk.text("secret/SKILL.md"), "---\ndescription: Secret\n---\nKey")
      assert.isFalse(existsSync(disk.path("secret/new.md")))
      assert.isFalse(existsSync(disk.path("nowhere.md")))
      // The link goes, never what it leads to.
      const key = (yield* ask.ReadSkill({ id })).files.find(({ path }) => path === "key.md")
      yield* ask.RemoveSkillFile({ id, path: "key.md", size: key?.size ?? 0 })
      yield* Effect.flip(ask.RemoveSkillFile({ id, path: "out/SKILL.md", size: 31 }))
      const { folder: at, count: files } = yield* ask.ReadSkill({ id })
      yield* Effect.flip(ask.RemoveSkill({ id, folder: at, files: files + 1 }))
      yield* ask.RemoveSkill({ id, folder: at, files })
      assert.isTrue(existsSync(disk.path("secret/SKILL.md")))
    }).pipe(Effect.scoped),
  )
})

describe("a skill that is a link", () => {
  it.effect("is followed when it is mine", () =>
    Effect.gen(function* () {
      const { disk, ask } = yield* start
      disk.link("secret", "claude/skills/dotfiles")
      const id = "mine/dotfiles"
      const { folder, linked, version } = yield* ask.ReadSkill({ id })
      assert.deepStrictEqual([folder, linked], [disk.path("secret"), true])
      yield* ask.SaveSkill({ id, was: version, instructions: "New" })
      assert.strictEqual(disk.text("secret/SKILL.md"), "---\ndescription: Secret\n---\nNew")
      const { folder: at, count: files } = yield* ask.ReadSkill({ id })
      yield* Effect.flip(ask.RemoveSkill({ id, folder: at, files: files + 1 }))
      yield* ask.RemoveSkill({ id, folder: at, files })
      assert.isTrue(existsSync(disk.path("secret/SKILL.md")))
    }).pipe(Effect.scoped),
  )

  it.effect("is not when a workspace leads out of itself", () =>
    Effect.gen(function* () {
      const { disk, ask } = yield* start
      disk.write("api/shared/skills/kept/SKILL.md", "Kept.")
      disk.link("api/shared/skills/kept", "api/.claude/skills/kept")
      disk.link("secret", "api/.claude/skills/stolen")
      disk.write("api/.claude/skills/half/a.md", "")
      disk.link("secret/SKILL.md", "api/.claude/skills/half/SKILL.md")
      const { skills: all, problems } = yield* ask.ListSkills()
      assert.deepStrictEqual(
        all.map((skill) => skill.id),
        ["workspace:api/kept", "mine/review"],
      )
      assert.sameMembers(
        problems.map(({ file }) => file),
        [disk.path("api/.claude/skills/stolen"), disk.path("api/.claude/skills/half")],
      )
      yield* Effect.flip(ask.ReadSkill({ id: "workspace:api/stolen" }))
    }).pipe(Effect.scoped),
  )

  it.effect("nor when all its skills are elsewhere: none is created there", () =>
    Effect.gen(function* () {
      const { disk, ask } = yield* start
      const given = { place: "workspace:api", name: "a", description: "", instructions: "" }
      disk.link("secret", "api/.claude")
      yield* Effect.flip(ask.CreateSkill(given))
      assert.isFalse(existsSync(disk.path("secret/skills")))
    }).pipe(Effect.scoped),
  )
})
