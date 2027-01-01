/**
 * A simulated GitHub (`@daive/connector-github/fake`): it speaks the part of GitHub's API this connector
 * uses, over HTTP on this computer, for the tests and the demo. No account is touched.
 */
import { createHash } from "node:crypto"
import { type FakeAnswer, type FakeRequest, fakeService } from "@daive/sdk/testing"
import { Effect } from "effect"
import {
  BRANCHES,
  FAILED_LOG,
  type FakeIssue,
  type FakePull,
  ME,
  OWNER,
  PEOPLE,
  REPOSITORIES,
  runningAgain,
  seedIssues,
  seedPulls,
} from "./world.ts"

export const FAKE_CLIENT_ID = "simulated-daive-app"
export const FAKE_CLIENT_SECRET = "simulated-secret"
/** A personal access token the simulated GitHub takes. */
export const FAKE_TOKEN = "github_pat_simulated"

const page = (
  title: string,
  content: string,
) => `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width"><title>Simulated GitHub</title>
<style>body{font:16px/1.5 system-ui;display:grid;place-items:center;min-height:100vh;margin:0;background:#0d1117;color:#eee}
main{max-width:24rem;padding:2rem;border:1px solid #333;border-radius:12px;background:#161b22}
button,a{box-sizing:border-box;display:block;text-align:center;text-decoration:none;width:100%;margin-top:1rem;padding:.6rem;border:0;border-radius:8px;background:#238636;color:#fff;font:inherit}
input{box-sizing:border-box;width:100%;padding:.6rem;font:1.25rem ui-monospace;text-align:center;border-radius:8px;border:1px solid #444;background:#0d1117;color:#fff}
small{color:#f5a524}</style><main><small>Simulated GitHub, no real account</small><h1>${title}</h1>${content}</main></html>`

const now = () => new Date().toISOString()
const data = (answer: object): FakeAnswer => ({ body: { data: answer } })
const failed = (message: string, type = "UNPROCESSABLE"): FakeAnswer => ({
  body: { data: null, errors: [{ type, message }] },
})

/** What the simulated GitHub does, and how to look inside. */
export const makeFakeGitHub = Effect.fn("makeFakeGitHub")(function* (port = 0) {
  /** The codes given to devices: whether the person said yes. */
  const codes = new Map<string, { readonly user: string; allowed: boolean }>()
  /** The codes given on its page, and the proof each one waits for. */
  const pageCodes = new Map<string, { readonly challenge: string; readonly back: string }>()
  const tokens = new Set<string>([FAKE_TOKEN])
  const refreshes = new Set<string>()
  const pulls: Array<FakePull> = []
  const issues: Array<FakeIssue> = []
  let made = 100
  const next = (what: string) => {
    made += 1
    return `${what}-${made}`
  }
  const nextNumber = () => Math.max(...[...pulls, ...issues].map(({ number }) => number)) + 1

  const grant = (): FakeAnswer => {
    const access_token = next("access")
    const refresh_token = next("refresh")
    tokens.add(access_token)
    refreshes.add(refresh_token)
    return { body: { access_token, refresh_token, token_type: "bearer", expires_in: 28_800 } }
  }

  const askCode = (url: string): FakeAnswer => {
    const device_code = next("device")
    const user_code = `DAIV-${1000 + made}`
    codes.set(device_code, { user: user_code, allowed: false })
    const verification_uri = `${url}/login/device`
    return {
      body: { device_code, user_code, verification_uri, expires_in: 900, interval: 0.2 },
    }
  }

  const device = ({ url: { searchParams } }: FakeRequest): FakeAnswer => {
    const typed = searchParams.get("code")
    const code = [...codes.values()].find(({ user }) => user === typed)
    if (code === undefined) {
      const form = `<form><input name="code" aria-label="Code" placeholder="DAIV-0000" autofocus><button>Authorize Daive</button></form>`
      return { body: page("Type the code Daive shows", form) }
    }
    code.allowed = true
    return { body: page("Daive is connected", "<p>You can go back to Daive.</p>") }
  }

  const authorize = ({ url: { searchParams } }: FakeRequest): FakeAnswer => {
    const back = searchParams.get("redirect_uri") ?? ""
    const code = next("code")
    pageCodes.set(code, { back, challenge: searchParams.get("code_challenge") ?? "" })
    const allow = new URL(back)
    allow.searchParams.set("code", code)
    allow.searchParams.set("state", searchParams.get("state") ?? "")
    const href = allow.href.replaceAll("&", "&amp;")
    return {
      body: page(
        "Authorize Daive",
        `<p>It will act in your name.</p><a href="${href}">Authorize</a>`,
      ),
    }
  }

  const token = ({ body }: FakeRequest): FakeAnswer => {
    const given = new URLSearchParams(body)
    if (given.get("client_id") !== FAKE_CLIENT_ID) {
      return { body: { error: "incorrect_client_credentials" } }
    }
    if (given.get("grant_type") === "refresh_token") {
      return refreshes.delete(given.get("refresh_token") ?? "")
        ? grant()
        : { body: { error: "bad_refresh_token" } }
    }
    if (given.get("grant_type") === "authorization_code") {
      const asked = pageCodes.get(given.get("code") ?? "")
      pageCodes.delete(given.get("code") ?? "")
      const proof = createHash("sha256")
        .update(given.get("code_verifier") ?? "")
        .digest("base64url")
      if (given.get("client_secret") !== FAKE_CLIENT_SECRET) {
        return { body: { error: "incorrect_client_credentials" } }
      }
      return asked?.challenge === proof && asked.back === given.get("redirect_uri")
        ? grant()
        : { body: { error: "bad_verification_code" } }
    }
    const device_code = given.get("device_code") ?? ""
    const code = codes.get(device_code)
    if (code === undefined) return { body: { error: "expired_token" } }
    if (!code.allowed) return { body: { error: "authorization_pending" } }
    codes.delete(device_code)
    return grant()
  }

  const said = (body: string) => ({ id: next("C"), author: ME, body, createdAt: now() })

  const review = (pull: FakePull, event: string, body: string) => {
    const states = { APPROVE: "APPROVED", REQUEST_CHANGES: "CHANGES_REQUESTED" } as const
    const state = event === "APPROVE" || event === "REQUEST_CHANGES" ? states[event] : null
    pull.reviews.nodes.push({ ...said(body), state: state ?? "COMMENTED", comments: { nodes: [] } })
    if (state !== null) {
      pull.reviewDecision = state
      pull.reviewRequests = { nodes: [] }
    }
  }

  const openPull = (url: string, input: Readonly<Record<string, string>>, isDraft: boolean) => {
    const repository = REPOSITORIES.find(({ id }) => id === input.repositoryId) ?? REPOSITORIES[0]
    const [like] = seedPulls(url)
    const number = nextNumber()
    const pull: FakePull = {
      ...(like as FakePull),
      id: next("PR"),
      number,
      title: input.title ?? "",
      body: input.body ?? "",
      url: `${url}/${OWNER}/${repository.name}/pull/${number}`,
      isDraft,
      viewerDidAuthor: true,
      author: ME,
      repository: {
        ...{ name: repository.name, owner: { login: OWNER } },
        url: `${url}/${OWNER}/${repository.name}`,
      },
      headRefName: input.headRefName ?? "",
      baseRefName: input.baseRefName ?? "",
      reviewRequests: { nodes: [] },
      comments: { nodes: [] },
      reviews: { nodes: [] },
      createdAt: now(),
      updatedAt: now(),
    }
    pulls.unshift(pull)
    return pull
  }

  const openIssue = (
    url: string,
    input: { repositoryId?: string; title: string; body?: string; assigneeIds?: Array<string> },
  ) => {
    const repository = REPOSITORIES.find(({ id }) => id === input.repositoryId) ?? REPOSITORIES[0]
    const number = nextNumber()
    const issue: FakeIssue = {
      id: next("I"),
      number,
      title: input.title,
      body: input.body ?? "",
      url: `${url}/${OWNER}/${repository.name}/issues/${number}`,
      state: "OPEN",
      stateReason: null,
      createdAt: now(),
      updatedAt: now(),
      repository: {
        ...{ name: repository.name, owner: { login: OWNER } },
        url: `${url}/${OWNER}/${repository.name}`,
      },
      assignees: { nodes: input.assigneeIds?.includes(ME.id) ? [ME] : [] },
      labels: { nodes: [] },
      milestone: null,
      comments: { nodes: [] },
      waitsFor: [],
      closedBy: [],
    }
    issues.unshift(issue)
    return issue
  }

  const closing = (one: FakeIssue) => ({
    nodes: pulls.filter(
      ({ number, repository }) =>
        one.closedBy.includes(number) && repository.name === one.repository.name,
    ),
  })
  const shown = (one: FakeIssue) => ({ ...one, closedByPullRequestsReferences: closing(one) })

  const reviewComments = () =>
    pulls.flatMap(({ reviews }) => reviews.nodes).flatMap(({ comments }) => comments.nodes)

  const graphql = ({ headers, body, url: { origin } }: FakeRequest): FakeAnswer => {
    const given = String(headers.authorization ?? "").replace(/^Bearer /, "")
    if (!tokens.has(given)) return { status: 401, body: { message: "Bad credentials" } }
    const { operationName, variables } = JSON.parse(body)
    const input = variables.input ?? {}
    const id =
      variables.id ??
      input.pullRequestId ??
      input.subjectId ??
      input.issueId ??
      input.assignableId ??
      input.id
    const pull = pulls.find((one) => one.id === id)
    const issue = issues.find((one) => one.id === id)
    const repository = REPOSITORIES.find(({ name }) => name === variables.name)
    const inIt = (one: FakePull | FakeIssue) => one.repository.name === variables.name
    const missing = failed("Could not resolve to a Repository.", "NOT_FOUND")
    const touch = (one: { updatedAt: string } | undefined) => {
      if (one !== undefined) one.updatedAt = now()
    }
    const kept = () => {
      touch(issue)
      return data({ [operationName]: { clientMutationId: null } })
    }

    switch (operationName) {
      case "Viewer":
        return data({ viewer: ME })
      case "People":
        return repository === undefined
          ? missing
          : data({
              repository: {
                assignableUsers: {
                  nodes: PEOPLE.map(({ login }) => ({ login, name: null })),
                  pageInfo: { hasNextPage: false, endCursor: null },
                },
              },
            })
      case "Repository":
      case "Place":
        return repository === undefined
          ? missing
          : data({
              repository: {
                id: repository.id,
                defaultBranchRef: { name: "main" },
                refs: {
                  nodes: [...BRANCHES, ...pulls.filter(inIt).map((one) => one.headRefName)].map(
                    (name) => ({ name }),
                  ),
                },
              },
            })
      case "PullRequests":
      case "Issues": {
        if (repository === undefined) return missing
        const all = (operationName === "Issues" ? issues.map(shown) : pulls).filter(inIt)
        return data({
          repository: {
            open: { nodes: all.filter(({ state }) => state === "OPEN") },
            over: {
              nodes: all.filter(({ state }) => state !== "OPEN").slice(0, variables.over),
            },
          },
        })
      }
      case "Blocking":
      case "ClosedBy": {
        if (issue === undefined) return data({ node: null })
        const mine = issues.filter(({ repository: { name } }) => name === issue.repository.name)
        return data({
          node: {
            blockedBy: { nodes: mine.filter(({ number }) => issue.waitsFor.includes(number)) },
            blocking: { nodes: mine.filter(({ waitsFor }) => waitsFor.includes(issue.number)) },
            closedByPullRequestsReferences: closing(issue),
          },
        })
      }
      case "Issue":
      case "Comments":
      case "Conversation":
        return data({ node: pull ?? (issue === undefined ? null : shown(issue)) })
      case "ReviewComment":
        return data({ node: reviewComments().find((one) => one.id === variables.id) ?? null })
      case "addComment":
        ;(pull ?? issue)?.comments.nodes.push(said(input.body))
        touch(pull ?? issue)
        return data({ [operationName]: { clientMutationId: null } })
      case "addPullRequestReview":
        if (pull === undefined) return failed("Could not resolve to a node.", "NOT_FOUND")
        if (pull.viewerDidAuthor) return failed("Can not approve your own pull request")
        review(pull, input.event, input.body ?? "")
        touch(pull)
        return data({ changed: { pullRequestReview: { pullRequest: pull } } })
      case "mergePullRequest":
        if (pull === undefined) return failed("Could not resolve to a node.", "NOT_FOUND")
        if (pull.headRefOid !== input.expectedHeadOid) {
          return failed("Head branch was modified. Review and try the merge again.")
        }
        pull.state = "MERGED"
        touch(pull)
        return data({ changed: { pullRequest: pull } })
      case "updatePullRequest":
        if (pull === undefined) return failed("Could not resolve to a node.", "NOT_FOUND")
        pull.baseRefName = input.baseRefName
        touch(pull)
        return data({ changed: { pullRequest: pull } })
      case "createPullRequest":
        return data({ changed: { pullRequest: openPull(origin, input, input.draft) } })
      case "createIssue":
        return data({ createIssue: { issue: shown(openIssue(origin, input)) } })
      case "updateIssue":
        if (issue !== undefined) {
          issue.title = input.title ?? issue.title
          issue.body = input.body ?? issue.body
        }
        return kept()
      case "addAssigneesToAssignable":
      case "removeAssigneesFromAssignable":
        if (issue !== undefined) {
          issue.assignees = { nodes: operationName.startsWith("add") ? [ME] : [] }
        }
        return kept()
      case "closeIssue":
      case "reopenIssue":
        if (issue !== undefined) {
          issue.state = operationName === "closeIssue" ? "CLOSED" : "OPEN"
          issue.stateReason = input.stateReason ?? "REOPENED"
        }
        return kept()
      default:
        return failed(`No operation ${operationName}`)
    }
  }

  const url = yield* fakeService((request) => {
    const { pathname, origin } = request.url
    const [, name, number] =
      /^\/api\/v3\/repos\/[^/]+\/([^/]+)\/pulls\/(\d+)\/files$/.exec(pathname) ?? []
    if (number !== undefined) {
      const pull = pulls.find(
        (one) => one.repository.name === name && one.number === Number(number),
      )
      return { body: pull?.files ?? [] }
    }
    const [, job] = /\/actions\/jobs\/(\d+)\/logs$/.exec(pathname) ?? []
    if (job !== undefined) return { body: FAILED_LOG }
    const [, answered] = /\/pulls\/\d+\/comments\/(\d+)\/replies$/.exec(pathname) ?? []
    if (answered !== undefined) {
      const first = reviewComments().find((one) => one.fullDatabaseId === answered)
      const review = pulls
        .flatMap(({ reviews }) => reviews.nodes)
        .find(({ comments }) => comments.nodes.some((one) => one === first))
      if (first === undefined) return { status: 404, body: { message: "Not Found" } }
      review?.comments.nodes.push({
        ...first,
        ...said(JSON.parse(request.body).body),
        fullDatabaseId: `${Date.now()}`,
        replyTo: { id: first.id },
      })
      return { status: 201, body: {} }
    }
    const [, run] = /\/actions\/runs\/(\d+)\/rerun-failed-jobs$/.exec(pathname) ?? []
    if (run !== undefined) {
      const pull = pulls.find((one) => JSON.stringify(one.commits).includes(`/runs/${run}/`))
      if (pull === undefined) return { status: 404, body: { message: "Not Found" } }
      pull.commits = runningAgain(pull.commits)
      return { status: 201, body: {} }
    }
    switch (pathname) {
      case "/login/device/code":
        return askCode(origin)
      case "/login/device":
        return device(request)
      case "/login/oauth/authorize":
        return authorize(request)
      case "/login/oauth/access_token":
        return token(request)
      case "/api/graphql":
        return graphql(request)
      default:
        return { body: page("Nothing here", "<p>The simulated GitHub has no such page.</p>") }
    }
  }, port)
  pulls.push(...seedPulls(url))
  issues.push(...seedIssues(url))

  return {
    url,
    pulls: pulls as ReadonlyArray<FakePull>,
    issues: issues as ReadonlyArray<FakeIssue>,
    /** An issue someone else writes on GitHub. */
    write: (title: string, body: string) => openIssue(url, { title, body, assigneeIds: [ME.id] }),
    /** Every token it gave is refused from now on. */
    revoke: () => tokens.clear(),
  }
})
