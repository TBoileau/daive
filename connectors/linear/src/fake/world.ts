/** What the simulated Linear holds. Nothing here comes from a real workspace. */

export const USERS = [
  { id: "u-ada", displayName: "ada", avatarUrl: null },
  { id: "u-grace", displayName: "grace", avatarUrl: null },
  { id: "u-alan", displayName: "alan", avatarUrl: null },
] as const

/** Whom everybody signs in as. */
export const ME = USERS[0]

const states = (team: string) =>
  (
    [
      ["Triage", "triage"],
      ["Backlog", "backlog"],
      ["Todo", "unstarted"],
      ["In Progress", "started"],
      ["In Review", "started"],
      ["Done", "completed"],
      ["Canceled", "canceled"],
    ] as const
  ).map(([name, type], position) => ({ id: `${team}-s${position}`, name, type, position }))

export const TEAMS = [
  { id: "t-shop", key: "SHOP", name: "Shop", states: { nodes: states("t-shop") } },
  { id: "t-data", key: "DATA", name: "Data", states: { nodes: states("t-data") } },
]

export interface FakeComment {
  readonly id: string
  readonly body: string
  readonly createdAt: string
  readonly user: { readonly displayName: string } | null
  readonly botActor: { readonly name: string } | null
}

export interface FakeIssue {
  readonly id: string
  readonly identifier: string
  readonly url: string
  readonly createdAt: string
  readonly team: { readonly key: string }
  title: string
  description: string | null
  priority: number
  updatedAt: string
  estimate: number | null
  dueDate: string | null
  state: { readonly id: string; readonly name: string; readonly type: string }
  assignee: (typeof USERS)[number] | null
  labels: { readonly nodes: ReadonlyArray<{ readonly name: string }> }
  cycle: { readonly number: number; readonly name: string | null } | null
  project: {
    readonly name: string
    readonly url: string
    readonly status: { readonly type: string }
  } | null
  projectMilestone: { readonly name: string; readonly status: string } | null
  /** Ids of those it blocks. */
  readonly blocks: ReadonlyArray<string>
  readonly attachments: {
    readonly nodes: ReadonlyArray<{
      readonly id: string
      readonly title: string
      readonly url: string
      readonly metadata: unknown
    }>
  }
  readonly comments: Array<FakeComment>
}

const HOUR = 60 * 60 * 1000
const ago = (hours: number) => new Date(Date.now() - hours * HOUR).toISOString()

/** `[team, state, title, priority, assignee, labels, hours, body]` */
const SEED: ReadonlyArray<
  readonly [number, number, string, number, number | null, ReadonlyArray<string>, number, string]
> = [
  [
    0,
    3,
    "The cart loses its discount after a refresh",
    1,
    0,
    ["Bug", "Checkout"],
    2,
    "A code applied to the cart disappears when the page is loaded again.\n\n**To reproduce**\n\n1. Add `SPRING` to a cart\n2. Refresh\n\nThe total goes back to the full price, and the code field is empty.",
  ],
  [
    0,
    2,
    "Show the delivery date before payment",
    2,
    0,
    ["Checkout"],
    5,
    "People ask support for it. The date is in the answer of the carrier already.",
  ],
  [0, 4, "Keep the filters when going back to the list", 3, 1, ["Catalog"], 9, ""],
  [0, 2, "Gift cards cannot pay for shipping", 2, 2, ["Bug", "Checkout"], 20, ""],
  [0, 1, "Let a shop close for holidays", 4, null, ["Idea"], 50, ""],
  [
    0,
    5,
    "Cut the weight of product images by half",
    3,
    0,
    ["Performance"],
    30,
    "From 1.2 MB to 540 kB.",
  ],
  [
    1,
    2,
    "Orders are counted twice on the day of a refund",
    2,
    0,
    ["Bug"],
    12,
    "The daily report adds the refunded order again. See `daily_orders.sql`.",
  ],
  [1, 3, "Move the nightly export to the new bucket", 3, 1, [], 28, ""],
  [1, 0, "Report asked by the finance team", 0, null, [], 3, ""],
]

/** By position in the seed: what blocks what. */
const BLOCKS: Readonly<Record<number, ReadonlyArray<string>>> = { 0: ["i-2", "i-4"], 5: ["i-1"] }

export const seed = (url: string): Array<FakeIssue> =>
  SEED.map(([team, state, title, priority, assignee, labels, hours, description], index) => {
    const { key, states: all } = TEAMS[team] as (typeof TEAMS)[number]
    const identifier = `${key}-${101 + index}`
    const { position: _, ...at } = all.nodes[state] as (typeof all.nodes)[number]
    return {
      id: `i-${index + 1}`,
      identifier,
      url: `${url}/acme/issue/${identifier}`,
      createdAt: ago(hours + 40),
      updatedAt: ago(hours),
      team: { key },
      title,
      description: description === "" ? null : description,
      priority,
      estimate: index % 3 === 0 ? 3 : null,
      dueDate: null,
      state: at,
      assignee: assignee === null ? null : (USERS[assignee] as (typeof USERS)[number]),
      labels: { nodes: labels.map((name) => ({ name })) },
      cycle: state > 1 && state < 5 ? { number: 14, name: null } : null,
      project:
        team === 0
          ? {
              name: "Smoother checkout",
              url: `${url}/acme/project/checkout`,
              status: { type: "started" },
            }
          : null,
      projectMilestone:
        team === 0 ? { name: index % 2 === 0 ? "Beta" : "Launch", status: "next" } : null,
      blocks: BLOCKS[index] ?? [],
      attachments: {
        nodes:
          index === 0
            ? [
                {
                  id: "a-1",
                  title: "Keep the discount of a cart",
                  url: "https://github.com/acme/shop/pull/41",
                  metadata: { status: "open" },
                },
                {
                  id: "a-2",
                  title: "The thread where it was told",
                  url: "https://chat.example.com/p/1",
                  metadata: {},
                },
              ]
            : [],
      },
      comments:
        index === 0
          ? [
              {
                id: "c-1",
                body: "It started with the release of Tuesday, I can see it in the logs.",
                createdAt: ago(1.5),
                user: { displayName: "grace" },
                botActor: null,
              },
            ]
          : [],
    }
  })
