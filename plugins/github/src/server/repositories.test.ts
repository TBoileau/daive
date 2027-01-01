import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"
import { originIn, repositoriesIn } from "./repositories.ts"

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
    const config = (url: string) =>
      `[core]\n\tbare = false\n[remote "other"]\n\turl = https://github.com/x/y.git\n[remote "origin"]\n\turl = ${url}\n\tfetch = +refs/heads/*\n`
    for (const url of [
      "https://github.com/acme/api.git",
      "git@github.com:acme/api.git",
      "https://github.com/acme/api",
    ]) {
      assert.deepStrictEqual(originIn(config(url)), { owner: "acme", name: "api" })
    }
    assert.isNull(originIn(config("https://gitlab.com/acme/api.git")))
    assert.isNull(originIn(""))
  })
})
