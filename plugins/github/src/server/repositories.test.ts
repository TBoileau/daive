import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"
import { repositoriesIn, repositoryAt } from "./repositories.ts"

describe("the repositories to follow", () => {
  it.effect("are those named", () =>
    Effect.gen(function* () {
      assert.deepStrictEqual(yield* repositoriesIn(" acme/api, acme/web.site "), [
        { owner: "acme", name: "api" },
        { owner: "acme", name: "web.site" },
      ])
      const { message } = yield* Effect.flip(repositoriesIn("acme"))
      assert.include(message, "owner/name")
    }),
  )

  it("are the one the project is cloned from, whatever the address looks like", () => {
    for (const address of [
      "https://github.com/acme/api.git\n",
      "git@github.com:acme/api.git",
      "ssh://git@github.com/acme/api",
      "https://github.com/acme/api/",
    ]) {
      assert.deepStrictEqual(repositoryAt(address), { owner: "acme", name: "api" })
    }
    assert.isNull(repositoryAt("https://gitlab.com/acme/api.git"))
    assert.isNull(repositoryAt(""))
  })
})
