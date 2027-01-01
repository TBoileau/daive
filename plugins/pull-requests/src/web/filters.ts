import { hasWords } from "@daive/sdk/web"
import type { PullRequest } from "../shared/pullRequest.ts"

export const searchIn = (query: URLSearchParams) => ({ search: query.get("search") ?? "" })

export const searched = <Pull extends PullRequest>(all: ReadonlyArray<Pull>, search: string) =>
  all.filter(({ key, title, branch, author }) =>
    hasWords([key, title, branch, author.name], search),
  )
