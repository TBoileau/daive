import { Effect, Exit } from "effect"

/**
 * What a service hardly ever changes: asked for again after ten minutes, or at once when it did not
 * answer.
 */
export const keptAWhile = <A, E, R>(ask: Effect.Effect<A, E, R>) =>
  Effect.cachedWithTTL(ask, (exit) => (Exit.isSuccess(exit) ? "10 minutes" : 0))

/** A part of a list of a GraphQL API, and where the next one starts. */
export interface PageOf<Node> {
  readonly nodes: ReadonlyArray<Node>
  readonly pageInfo: { readonly hasNextPage: boolean; readonly endCursor: string | null }
}

/** All of a list that comes page by page, up to `most` of them. */
export const allPages = Effect.fnUntraced(function* <Node, E, R>(
  ask: (after: string | null) => Effect.Effect<PageOf<Node>, E, R>,
  most = 10,
) {
  const all: Array<Node> = []
  let after: string | null = null
  for (let page = 0; page < most; page += 1) {
    const { nodes, pageInfo }: PageOf<Node> = yield* ask(after)
    all.push(...nodes)
    after = pageInfo.endCursor
    if (!pageInfo.hasNextPage) break
  }
  return all
})
