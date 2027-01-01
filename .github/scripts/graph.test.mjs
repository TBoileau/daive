import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { affectedBy, lockChanges, problemsOf } from "./graph.mjs"

const pack = (name, folder, needs = []) => ({ name, folder, needs, scripts: [] })
const WORKSPACE = [
  pack("@acme/ui", "packages/ui"),
  pack("@acme/sdk", "packages/sdk", ["@acme/ui", "effect"]),
  pack("@acme/github", "connectors/github", ["@acme/sdk"]),
  pack("@acme/linear", "connectors/linear", ["@acme/sdk"]),
]
const affected = (files, lock) =>
  affectedBy(files, WORKSPACE, lock).packages.map((one) => one.name.replace("@acme/", ""))

describe("affectedBy", () => {
  it("runs a plugin alone", () => {
    assert.deepEqual(affected(["connectors/github/src/index.ts"]), ["github"])
  })
  it("adds what depends on it, from near or far", () => {
    assert.deepEqual(affected(["packages/sdk/src/a.ts"]), ["sdk", "github", "linear"])
    assert.deepEqual(affected(["packages/ui/src/a.ts"]), ["ui", "sdk", "github", "linear"])
  })
  it("runs nothing for the words at the root", () => {
    assert.deepEqual(affected(["README.md", "LICENSE"]), [])
  })
  it("runs everything for what every package reads, or what it does not know", () => {
    for (const file of ["tsconfig.base.json", ".github/workflows/ci.yml", "new/thing.ts"]) {
      assert.equal(affected([file]).length, 4, file)
    }
    assert.equal(affected(["pnpm-lock.yaml"], { all: true, folders: [] }).length, 4)
  })
  it("follows the lockfile to who it concerns", () => {
    const lock = { all: false, folders: ["connectors/linear"] }
    assert.deepEqual(affected(["pnpm-lock.yaml"], lock), ["linear"])
  })
  it("is not fooled by a folder that starts the same", () => {
    assert.equal(affected(["packages/ui-old/a.ts"]).length, 4)
  })
})

const LOCK = `lockfileVersion: '9.0'

settings:
  autoInstallPeers: true

importers:

  .:
    devDependencies:
      vitest:
        version: 5.1.2

  packages/ui:
    dependencies:
      react:
        version: 19.3.1

  connectors/github:
    dependencies: {}

packages:

  react@19.3.1:
    resolution: {integrity: sha512-a}

snapshots:

  react@19.3.1: {}

  '@x/y@1.0.0':
    dependencies:
      z: 1.0.0
`

describe("lockChanges", () => {
  const after = (...changes) =>
    lockChanges(
      LOCK,
      changes.reduce((text, [from, to]) => {
        assert.ok(text.includes(from), from)
        return text.replace(from, to)
      }, LOCK),
    )
  it("names who gets a new dependency", () => {
    const added = after(
      [
        "connectors/github:\n    dependencies: {}",
        "connectors/github:\n    dependencies:\n      z: 2",
      ],
      ["snapshots:\n", "snapshots:\n\n  z@2.0.0: {}\n"],
    )
    assert.deepEqual(added, { all: false, folders: ["connectors/github"] })
  })
  it("runs everything when an entry that stays changed", () => {
    assert.equal(after(["z: 1.0.0", "z: 1.0.1"]).all, true)
    assert.equal(
      after(["react@19.3.1: {}", "react@19.3.1:\n    dependencies:\n      q: 1"]).all,
      true,
    )
    assert.equal(after(["sha512-a", "sha512-b"]).all, true)
  })
  it("runs everything for a setting, or a tool of the root", () => {
    assert.equal(after(["autoInstallPeers: true", "autoInstallPeers: false"]).all, true)
    assert.equal(after(["version: 5.1.2", "version: 5.2.0"]).all, true)
    assert.equal(lockChanges("", LOCK).all, true)
  })
})

describe("problemsOf", () => {
  const found = (path, text, packages = WORKSPACE) => problemsOf(packages, [{ path, text }])
  it("takes what is declared", () => {
    assert.deepEqual(found("packages/sdk/src/a.ts", 'import { a } from "@acme/ui/types"'), [])
    assert.deepEqual(found("packages/ui/src/b/a.ts", 'import "../c.ts"'), [])
  })
  it("refuses what is not", () => {
    const [one] = found("packages/ui/src/a.ts", 'export { a } from "@acme/sdk/i18n"')
    assert.match(one, /declare it in packages\/ui\/package.json/)
  })
  it("refuses the way through the folders, in CSS too", () => {
    assert.equal(found("packages/sdk/src/a.ts", 'import("../../ui/src/index.ts")').length, 1)
    assert.equal(
      found("connectors/github/src/a.css", '@import "../../../packages/ui/src/theme.css";').length,
      1,
    )
  })
  it("refuses a circle", () => {
    const circle = [pack("a", "a", ["b"]), pack("b", "b", ["a"]), pack("c", "c", ["a"])]
    assert.equal(problemsOf(circle, []).length, 2)
  })
})
