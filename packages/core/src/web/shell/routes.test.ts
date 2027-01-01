import { literal } from "@daive/sdk/i18n"
import { House } from "lucide-react"
import { assert, describe, it } from "vitest"
import { entryAt, matchPath, placed, routeAt } from "./routes.ts"

const page = (path: string) => ({ path, component: () => null, title: literal(path) })

describe("the addresses of the app", () => {
  it("read the parameters of a page", () => {
    assert.deepStrictEqual(matchPath("/", "/"), {})
    assert.deepStrictEqual(matchPath("/issues/:id", "/issues/a%2Fb"), { id: "a/b" })
    assert.deepStrictEqual(matchPath("/issues/:id", "/issues/%E0%A4%A"), { id: "%E0%A4%A" })
    assert.deepStrictEqual(matchPath("/files/*", "/files/a/b"), { "*": "a/b" })
    assert.strictEqual(matchPath("/issues/:id", "/issues"), null)
    assert.strictEqual(matchPath("/issues", "/issues/1"), null)
  })

  it("are under the one of whoever declares them", () => {
    const { routes, navigation } = placed("/issues", {
      pages: [page("/"), page("/new"), page("/:id")],
      navigation: [{ label: literal("Issues"), icon: House }],
    })
    assert.deepStrictEqual(
      routes.map(({ pattern }) => pattern),
      ["/issues", "/issues/new", "/issues/:id"],
    )
    assert.strictEqual(routeAt(routes, "/issues/new")?.pattern, "/issues/new")
    assert.deepStrictEqual(routeAt(routes, "/issues/7")?.params, { id: "7" })
    assert.strictEqual(routeAt(routes, "/nowhere"), undefined)
    assert.strictEqual(navigation[0]?.href, "/issues")
  })

  it("light the closest entry of the navigation", () => {
    const entries = [{ href: "/" }, { href: "/issues" }, { href: "/issues/mine" }]
    assert.strictEqual(entryAt(entries, "/")?.href, "/")
    assert.strictEqual(entryAt(entries, "/issues/7")?.href, "/issues")
    assert.strictEqual(entryAt(entries, "/issues/mine")?.href, "/issues/mine")
    assert.strictEqual(entryAt(entries, "/other"), undefined)
  })

  it("light a view on that view alone", () => {
    const entries = [{ href: "/issues" }, { href: "/issues?view=a%20b" }]
    assert.strictEqual(entryAt(entries, "/issues", "a b")?.href, "/issues?view=a%20b")
    assert.strictEqual(entryAt(entries, "/issues", "other")?.href, "/issues")
    assert.strictEqual(entryAt(entries, "/issues/7", "a b")?.href, "/issues")
  })
})
