/**
 * A simulated Linear (`@daive/connector-linear/fake`): it speaks the part of Linear's API this connector
 * uses, over HTTP on this computer, for the tests and the demo. No account is touched.
 */
import { createHash } from "node:crypto"
import { type FakeAnswer, type FakeRequest, fakeService } from "@daive/sdk/testing"
import { Effect } from "effect"
import { type FakeIssue, ME, seed, TEAMS, USERS } from "./world.ts"

export const FAKE_CLIENT_ID = "simulated-daive-app"
export const FAKE_CLIENT_SECRET = "simulated-secret"
/** A personal API key the simulated Linear takes. */
export const FAKE_API_KEY = "lin_api_simulated"

interface Code {
  readonly challenge: string
  readonly back: string
}

const refused: FakeAnswer = {
  status: 401,
  body: { errors: [{ message: "Refused", extensions: { code: "AUTHENTICATION_ERROR" } }] },
}

const consent = (allow: string) => `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width"><title>Simulated Linear</title>
<style>body{font:16px/1.5 system-ui;display:grid;place-items:center;min-height:100vh;margin:0;background:#101012;color:#eee}
main{max-width:24rem;padding:2rem;border:1px solid #333;border-radius:12px;background:#18181b}
a{display:block;margin-top:1.5rem;padding:.6rem;border-radius:8px;background:#5e6ad2;color:#fff;text-align:center;text-decoration:none}
small{color:#f5a524}</style>
<main><small>Simulated Linear, no real account</small><h1>Daive wants access to Acme</h1>
<p>It will read and change issues as ${ME.displayName}.</p><a href="${allow}">Authorize Daive</a></main></html>`

/** What the simulated Linear does, and how to look inside. */
export const makeFakeLinear = Effect.fn("makeFakeLinear")(function* (port = 0) {
  const codes = new Map<string, Code>()
  const tokens = new Set<string>([FAKE_API_KEY])
  const refreshes = new Set<string>()
  const issues: Array<FakeIssue> = []
  let made = 0
  const next = (what: string) => {
    made += 1
    return `${what}-${made}`
  }

  const grant = (): FakeAnswer => {
    const access_token = next("access")
    const refresh_token = next("refresh")
    tokens.add(access_token)
    refreshes.add(refresh_token)
    return { body: { access_token, refresh_token, token_type: "Bearer", expires_in: 86_399 } }
  }

  const authorize = ({ url: { searchParams } }: FakeRequest): FakeAnswer => {
    const back = searchParams.get("redirect_uri") ?? ""
    const code = next("code")
    codes.set(code, { back, challenge: searchParams.get("code_challenge") ?? "" })
    const allow = new URL(back)
    allow.searchParams.set("code", code)
    allow.searchParams.set("state", searchParams.get("state") ?? "")
    return { body: consent(allow.href.replaceAll("&", "&amp;")) }
  }

  const token = ({ body }: FakeRequest): FakeAnswer => {
    const given = new URLSearchParams(body)
    const invalid = { status: 400, body: { error: "invalid_grant" } }
    if (given.get("client_id") !== FAKE_CLIENT_ID) return invalid
    // Its app is public: a secret is not needed, and must be the right one.
    if (![null, FAKE_CLIENT_SECRET].includes(given.get("client_secret"))) return invalid
    if (given.get("grant_type") === "refresh_token") {
      return refreshes.delete(given.get("refresh_token") ?? "") ? grant() : invalid
    }
    const code = codes.get(given.get("code") ?? "")
    codes.delete(given.get("code") ?? "")
    const proof = createHash("sha256")
      .update(given.get("code_verifier") ?? "")
      .digest("base64url")
    return code?.challenge === proof && code.back === given.get("redirect_uri") ? grant() : invalid
  }

  const change = (issue: FakeIssue, input: Readonly<Record<string, unknown>>) => {
    if (typeof input.title === "string") issue.title = input.title
    if (typeof input.description === "string") issue.description = input.description
    if (typeof input.priority === "number") issue.priority = input.priority
    if ("assigneeId" in input) issue.assignee = input.assigneeId === ME.id ? ME : null
    const state = TEAMS.flatMap(({ states }) => states.nodes).find(({ id }) => id === input.stateId)
    if (state !== undefined) issue.state = { id: state.id, name: state.name, type: state.type }
    issue.updatedAt = new Date().toISOString()
    return issue
  }

  const create = (url: string, input: Readonly<Record<string, unknown>>) => {
    const team = TEAMS.find(({ id }) => id === input.teamId)
    if (team === undefined) return null
    const identifier = `${team.key}-${101 + issues.length}`
    const now = new Date().toISOString()
    const { id, name, type } = team.states.nodes[2] as (typeof team.states.nodes)[number]
    const issue: FakeIssue = {
      id: next("i-new"),
      identifier,
      url: `${url}/acme/issue/${identifier}`,
      createdAt: now,
      updatedAt: now,
      team: { key: team.key },
      title: "",
      description: null,
      priority: 0,
      estimate: null,
      dueDate: null,
      state: { id, name, type },
      assignee: null,
      labels: { nodes: [] },
      cycle: null,
      project: null,
      projectMilestone: null,
      blocks: [],
      attachments: { nodes: [] },
      comments: [],
    }
    issues.unshift(change(issue, input))
    return issue
  }

  const graphql = ({ headers, body, url }: FakeRequest): FakeAnswer => {
    const given = String(headers.authorization ?? "").replace(/^Bearer /, "")
    if (!tokens.has(given)) return refused
    const { operationName, variables } = JSON.parse(body)
    const one = issues.find(({ id }) => id === (variables.id ?? variables.input?.issueId))
    switch (operationName) {
      case "Viewer":
        return { body: { data: { viewer: ME, organization: { name: "Acme" } } } }
      case "Users": {
        const nodes = USERS.map((user) => ({
          ...user,
          name: user.displayName,
          active: true,
          app: false,
        }))
        return {
          body: { data: { users: { nodes, pageInfo: { hasNextPage: false, endCursor: null } } } },
        }
      }
      case "Teams":
        return { body: { data: { viewer: { teams: { nodes: TEAMS } } } } }
      case "Issues": {
        const keys: ReadonlyArray<string> = variables.filter.team.key.in
        const from = Number(variables.after ?? 0)
        const found = issues.filter(({ team }) => keys.includes(team.key))
        const to = from + 5
        return {
          body: {
            data: {
              issues: {
                nodes: found.slice(from, to),
                pageInfo: { hasNextPage: to < found.length, endCursor: String(to) },
              },
            },
          },
        }
      }
      case "Comments":
        return { body: { data: { issue: { comments: { nodes: one?.comments ?? [] } } } } }
      case "Links": {
        const related = (all: ReadonlyArray<FakeIssue>, as: string) => ({
          nodes: all.map((issue) => ({ type: "blocks", [as]: issue })),
        })
        return {
          body: {
            data: {
              issue: one && {
                relations: related(
                  issues.filter(({ id }) => one.blocks.includes(id)),
                  "relatedIssue",
                ),
                inverseRelations: related(
                  issues.filter(({ blocks }) => blocks.includes(one.id)),
                  "issue",
                ),
                attachments: one.attachments,
              },
            },
          },
        }
      }
      case "CreateIssue":
        return { body: { data: { issueCreate: { issue: create(url.origin, variables.input) } } } }
      case "UpdateIssue":
        return {
          body: {
            data: {
              issueUpdate: { issue: one === undefined ? null : change(one, variables.input) },
            },
          },
        }
      case "Comment":
        one?.comments.push({
          id: next("c"),
          body: variables.input.body,
          createdAt: new Date().toISOString(),
          user: ME,
          botActor: null,
        })
        return { body: { data: { commentCreate: { success: one !== undefined } } } }
      default:
        return { status: 400, body: { errors: [{ message: `No operation ${operationName}` }] } }
    }
  }

  const url = yield* fakeService((request) => {
    switch (request.url.pathname) {
      case "/oauth/authorize":
        return authorize(request)
      case "/oauth/token":
        return token(request)
      case "/graphql":
        return graphql(request)
      default:
        return { body: "<p>This page of the simulated Linear does not exist.</p>" }
    }
  }, port)
  issues.push(...seed(url))

  return {
    url,
    issues: issues as ReadonlyArray<FakeIssue>,
    /** An issue someone else writes on Linear. */
    write: (title: string, description: string) =>
      create(url, { teamId: TEAMS[0]?.id, title, description, assigneeId: ME.id, priority: 2 }),
    /** Every token it gave is refused from now on. */
    revoke: () => tokens.clear(),
  }
})
