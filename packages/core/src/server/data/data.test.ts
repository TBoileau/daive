import { mkdir, readFile, writeFile } from "node:fs/promises"
import { join } from "node:path"
import type { SchemaFields } from "@daive/sdk/schema"
import { Effect } from "effect"
import { afterEach, assert, beforeEach, describe, it } from "vitest"
import { data } from "../../shared/data.ts"
import { ask, makeProject, withDaive } from "../../testing/startForTest.ts"

let project: Awaited<ReturnType<typeof makeProject>>
beforeEach(async () => {
  project = await makeProject()
})
afterEach(() => project.remove())
const daive = (use: (url: string) => Promise<void>) => withDaive(project.projectFolder, null, use)

const PERSON: SchemaFields = [{ name: "email", required: true, type: { kind: "text" } }]
const TEAM: SchemaFields = [{ name: "lead", required: true, type: { kind: "ref", to: "Person" } }]

describe("the schemas", () => {
  it("are files of the project, which point at one another", () =>
    daive(async (url) => {
      const save = (name: string, fields: SchemaFields) =>
        ask(url, data, (client) => client.SaveSchema({ name, fields, was: null }))
      const missing = await save("Team", TEAM).catch(String)
      assert.include(String(missing), 'no schema "Person"')
      await save("Person", PERSON)
      await save("Team", TEAM)
      const read = await ask(url, data, (client) => client.ReadSchemas())
      assert.deepStrictEqual(
        read.schemas.map(({ name, fields }) => [name, fields]),
        [
          ["Person", PERSON],
          ["Team", TEAM],
        ],
      )
      const file = await readFile(join(project.projectFolder, "daive/schemas/Team.json"), "utf8")
      assert.include(file, '"$ref"')
      const used = await ask(url, data, (client) =>
        Effect.flip(client.RemoveSchema({ name: "Person" })),
      )
      assert.include(String(used), "used by Team")
    }))

  it("that are wrong are said, and hide none of the others", async () => {
    const folder = join(project.projectFolder, "daive/schemas")
    await mkdir(folder, { recursive: true })
    await writeFile(join(folder, "Broken.json"), "{")
    await daive(async (url) => {
      await ask(url, data, (client) =>
        client.SaveSchema({ name: "Person", fields: PERSON, was: null }),
      )
      const { schemas, problems } = await ask(url, data, (client) => client.ReadSchemas())
      assert.lengthOf(schemas, 1)
      assert.include(problems[0]?.file, "Broken.json")
    })
  })
})

describe("a variable", () => {
  it("holds what its type says", () =>
    daive(async (url) => {
      const save = (value: string | number) =>
        ask(url, data, (client) =>
          client.SaveVariable({
            ...{ name: "most", help: "", type: { kind: "number" }, value, was: null },
          }),
        )
      let refused = false
      await save("many").catch(() => {
        refused = true
      })
      assert.isTrue(refused)
      await save(3)
      const { variables } = await ask(url, data, (client) => client.ReadVariables())
      assert.deepInclude(variables[0], { name: "most", value: 3 })
    }))
})
