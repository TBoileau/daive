import { Effect, Schema } from "effect"
import type { Api } from "./api.ts"
import { ownId, placeOf, type Repository, repositoryOf } from "./repositories.ts"

/** What issues and pull requests have in common in the answers of GitHub. */
export const Nodes = <S extends Schema.Top>(node: S) => Schema.Struct({ nodes: Schema.Array(node) })

export const RepositoryNode = Schema.Struct({
  name: Schema.String,
  owner: Schema.Struct({ login: Schema.String }),
  /** What it is cloned from. */
  url: Schema.String,
})

/** Where an issue or a pull request is, and what people call it: `api#12`. */
export const placeAndKeyOf = (node: {
  readonly number: number
  readonly repository: typeof RepositoryNode.Type
}) => {
  const { name, owner, url } = node.repository
  return {
    ...{ place: placeOf({ owner: owner.login, name }), key: `${name}#${node.number}` },
    repository: url,
  }
}

/** `null` for an account that was deleted. */
export const Author = Schema.NullOr(Schema.Struct({ login: Schema.String }))
export const authorName = (author: typeof Author.Type) => author?.login ?? "ghost"

export const Said = Schema.Struct({
  id: Schema.String,
  author: Author,
  body: Schema.String,
  createdAt: Schema.String,
})

/** What a repository has open, and the last of what is over. */
export const Listed = <S extends Schema.Top>(node: S) =>
  Schema.Struct({ repository: Schema.Struct({ open: Nodes(node), over: Nodes(node) }) })

export const addComment = (api: Api, id: string, body: string) =>
  api
    .graphql(
      "addComment",
      "mutation addComment($input: AddCommentInput!) { addComment(input: $input) { clientMutationId } }",
      { input: { subjectId: ownId(id), body } },
      Schema.Unknown,
    )
    .pipe(Effect.asVoid)

/** The id GitHub creates things in `place` with. */
export const repositoryId = (api: Api, place: string) =>
  Effect.map(
    api.graphql(
      "Repository",
      "query Repository($owner: String!, $name: String!) { repository(owner: $owner, name: $name) { id } }",
      repositoryOf(place) satisfies Repository,
      Schema.Struct({ repository: Schema.Struct({ id: Schema.String }) }),
    ),
    ({ repository }) => repository.id,
  )
