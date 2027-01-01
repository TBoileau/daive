import { assert, describe, it } from "@effect/vitest"
import { GITHUB } from "../shared/plugin.ts"
import { repositoryAt } from "./repositories.ts"

describe("the repositories to follow", () => {
  it("are the one the project is cloned from, whatever the address looks like", () => {
    for (const address of [
      "https://github.com/acme/api.git\n",
      "git@github.com:acme/api.git",
      "ssh://git@github.com/acme/api",
      "https://github.com/acme/api/",
    ]) {
      assert.deepStrictEqual(repositoryAt(address, GITHUB), { owner: "acme", name: "api" })
    }
    assert.isNull(repositoryAt("https://gitlab.com/acme/api.git", GITHUB))
    assert.isNull(repositoryAt("https://github.com.evil.example/acme/api.git", GITHUB))
    assert.isNull(repositoryAt("", GITHUB))
    assert.deepStrictEqual(
      repositoryAt("git@git.acme.example:shop/api.git", "https://git.acme.example"),
      { owner: "shop", name: "api" },
    )
  })
})
