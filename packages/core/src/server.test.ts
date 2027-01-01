import { assert, describe, it } from "vitest"
import { startWeb } from "./server.ts"

describe("startWeb", () => {
  it("serves the page, its script and its styles, to this computer only", async () => {
    const server = await startWeb(0)
    try {
      const url = server.resolvedUrls?.local[0] ?? ""
      assert.match(url, /^http:\/\/127\.0\.0\.1:\d+\/$/)
      assert.deepStrictEqual(server.resolvedUrls?.network, [])
      assert.include(await (await fetch(url)).text(), '<div id="root">')
      assert.strictEqual((await fetch(`${url}main.tsx`)).status, 200)
      // A class only the kit uses, and one only the home page does.
      const styles = await (
        await fetch(`${url}index.css`, { headers: { accept: "text/css" } })
      ).text()
      assert.include(styles, ".bg-canvas")
      assert.include(styles, ".text-display-lg")
    } finally {
      await server.close()
    }
  })
})
