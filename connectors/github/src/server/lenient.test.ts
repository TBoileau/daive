import { Failure } from "@daive/sdk/plugin"
import { assert, it } from "@effect/vitest"
import { Effect, Stream } from "effect"
import type { Api } from "./api.ts"
import { makeIssueSource } from "./issueSource.ts"
import { peopleOf } from "./people.ts"

/** An API that answers each request as `answer` says. */
const apiOf = (
  answer: (query: string, variables: { readonly name?: string }) => Effect.Effect<unknown, Failure>,
) =>
  ({
    graphql: (_operation: string, query: string, variables: object) => answer(query, variables),
  }) as unknown as Api
const repositories = Effect.succeed([
  { owner: "acme", name: "gone" },
  { owner: "acme", name: "shop" },
])

it.effect("names the people of the other repositories when one is gone", () =>
  Effect.gen(function* () {
    const api = apiOf((_query, { name }) =>
      name === "gone"
        ? Effect.fail(Failure.of("Could not resolve to a Repository."))
        : Effect.succeed({
            repository: {
              assignableUsers: {
                nodes: [{ login: "ada", name: null }],
                pageInfo: { hasNextPage: false, endCursor: null },
              },
            },
          }),
    )
    assert.deepStrictEqual(
      (yield* peopleOf({ api, repositories })).map(({ id }) => id),
      ["ada"],
    )
    const none = apiOf(() => Effect.fail(Failure.of("Down")))
    assert.strictEqual((yield* Effect.flip(peopleOf({ api: none, repositories }))).message, "Down")
  }),
)

it.effect("lists the issues of a server that does not say their pull requests", () =>
  Effect.gen(function* () {
    const node = {
      ...{ id: "I1", number: 1, title: "Cart", body: "", url: "https://example.test/1" },
      ...{ state: "OPEN", stateReason: null, createdAt: "2026-01-01", updatedAt: "2026-01-01" },
      repository: { name: "shop", owner: { login: "acme" }, url: "https://example.test" },
      ...{ assignees: { nodes: [] }, labels: null, milestone: null },
    }
    const source = makeIssueSource({
      api: apiOf((query) =>
        query.includes("closedByPullRequestsReferences")
          ? Effect.fail(
              Failure.of("Field 'closedByPullRequestsReferences' doesn't exist on type 'Issue'"),
            )
          : Effect.succeed({ repository: { open: { nodes: [node] }, over: { nodes: [] } } }),
      ),
      account: { id: "U1", name: "ada", space: null },
      repositories: Effect.succeed([{ owner: "acme", name: "shop" }]),
      settings: Effect.succeed({ over: 10, every: 1 }),
      changes: Stream.empty,
    })
    const [issue] = yield* source.list
    assert.strictEqual(issue?.key, "shop#1")
    assert.isUndefined(issue?.pullRequests)
  }),
)
