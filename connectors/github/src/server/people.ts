import { authorHref } from "@daive/plugin-pull-requests/contract"
import type { Failure } from "@daive/sdk/plugin"
import { allPages } from "@daive/sdk/server"
import { Effect, Schema } from "effect"
import type { Api } from "./api.ts"
import type { Repository } from "./repositories.ts"

const Assignable = Schema.Struct({
  repository: Schema.Struct({
    assignableUsers: Schema.Struct({
      nodes: Schema.Array(
        Schema.Struct({ login: Schema.String, name: Schema.NullOr(Schema.String) }),
      ),
      pageInfo: Schema.Struct({
        hasNextPage: Schema.Boolean,
        endCursor: Schema.NullOr(Schema.String),
      }),
    }),
  }),
})

/** Those who work on the repositories that are followed, each once. */
export const peopleOf = Effect.fnUntraced(function* ({
  api,
  repositories,
}: {
  readonly api: Api
  readonly repositories: Effect.Effect<ReadonlyArray<Repository>, Failure>
}) {
  const peopleIn = (repository: Repository) =>
    allPages((after) =>
      Effect.map(
        api.graphql(
          "People",
          `query People($owner: String!, $name: String!, $after: String) {
            repository(owner: $owner, name: $name) { assignableUsers(first: 100, after: $after) {
              nodes { login name } pageInfo { hasNextPage endCursor } } } }`,
          { ...repository, after },
          Assignable,
        ),
        ({ repository }) => repository.assignableUsers,
      ),
    )
  // A repository that is gone does not take away those of the others.
  const [found, [problem]] = yield* Effect.partition(yield* repositories, peopleIn, {
    concurrency: 4,
  })
  if (found.length === 0 && problem !== undefined) return yield* problem
  const people = found
    .flat()
    .map(({ login, name }) => ({ id: login, name: name || login, href: authorHref(login) }))
  return [...new Map(people.map((one) => [one.id, one])).values()]
})
