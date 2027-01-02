/** What the simulated GitHub holds. Nothing here comes from a real repository. */

const user = (login: string) => ({ id: `U-${login}`, login, avatarUrl: "" })
/** Whom everybody signs in as. */
export const ME = user("ada")
const GRACE = user("grace")
const ALAN = user("alan")
export const PEOPLE = [ME, GRACE, ALAN]

export const OWNER = "acme"
export const REPOSITORIES = [
  { id: "R-shop", name: "shop" },
  { id: "R-reports", name: "reports" },
] as const

interface Said {
  readonly id: string
  readonly author: { readonly login: string }
  readonly body: string
  readonly createdAt: string
}

export interface FakeFile {
  readonly filename: string
  readonly additions: number
  readonly deletions: number
  readonly patch?: string
}

export interface FakePull {
  readonly id: string
  readonly number: number
  readonly title: string
  readonly body: string
  readonly url: string
  state: "OPEN" | "MERGED" | "CLOSED"
  readonly isDraft: boolean
  readonly viewerDidAuthor: boolean
  readonly author: typeof ME
  readonly repository: {
    readonly name: string
    readonly url: string
    readonly owner: { readonly login: string }
  }
  readonly headRefName: string
  readonly isCrossRepository: boolean
  baseRefName: string
  readonly headRefOid: string
  reviewDecision: "APPROVED" | "CHANGES_REQUESTED" | "REVIEW_REQUIRED" | null
  readonly mergeable: "MERGEABLE" | "CONFLICTING" | "UNKNOWN"
  readonly additions: number
  readonly deletions: number
  readonly createdAt: string
  updatedAt: string
  reviewRequests: { readonly nodes: ReadonlyArray<{ readonly requestedReviewer: typeof ME }> }
  readonly latestOpinionatedReviews: { readonly nodes: ReadonlyArray<{ readonly state: string }> }
  readonly reviewThreads: { readonly nodes: ReadonlyArray<{ readonly isResolved: boolean }> }
  commits: { readonly nodes: ReadonlyArray<object> }
  readonly comments: { readonly nodes: Array<Said> }
  readonly reviews: {
    readonly nodes: Array<
      Said & {
        readonly state: string
        readonly comments: {
          readonly nodes: Array<
            Said & {
              readonly fullDatabaseId: string
              readonly path: string
              readonly line: number
              readonly diffHunk: string
              readonly replyTo: { readonly id: string } | null
            }
          >
        }
      }
    >
  }
  readonly files: ReadonlyArray<FakeFile>
}

export interface FakeIssue {
  readonly id: string
  readonly number: number
  title: string
  body: string
  readonly url: string
  state: "OPEN" | "CLOSED"
  stateReason: string | null
  readonly createdAt: string
  updatedAt: string
  readonly repository: FakePull["repository"]
  assignees: { readonly nodes: ReadonlyArray<typeof ME> }
  readonly labels: { readonly nodes: ReadonlyArray<{ readonly name: string }> }
  readonly milestone: {
    readonly title: string
    readonly url: string
    readonly state: string
  } | null
  readonly comments: { readonly nodes: Array<Said> }
  /** Numbers of the issues it waits for, and of the pull requests that close it. */
  readonly waitsFor: ReadonlyArray<number>
  readonly closedBy: ReadonlyArray<number>
}

const HOUR = 60 * 60 * 1000
const ago = (hours: number) => new Date(Date.now() - hours * HOUR).toISOString()

const repository = (url: string, name: string) => ({
  ...{ name, owner: { login: OWNER } },
  url: `${url}/${OWNER}/${name}`,
})

let runs = 0
const checks = (...states: ReadonlyArray<"SUCCESS" | "FAILURE" | null>) => {
  runs += 1
  return {
    nodes: [
      {
        commit: {
          statusCheckRollup: {
            contexts: {
              nodes: states.map((conclusion, index) => ({
                name: ["lint", "test", "build"][index] ?? "check",
                status: conclusion === null ? "IN_PROGRESS" : "COMPLETED",
                conclusion,
                detailsUrl: `https://github.test/acme/shop/actions/runs/${runs}/job/${runs}${index}`,
              })),
            },
          },
        },
      },
    ],
  }
}

/** The same checks, those that failed running. */
export const runningAgain = (commits: FakePull["commits"]): FakePull["commits"] =>
  JSON.parse(
    JSON.stringify(commits).replaceAll(
      '"status":"COMPLETED","conclusion":"FAILURE"',
      '"status":"IN_PROGRESS","conclusion":null',
    ),
  )

export const FAILED_LOG = [
  "pnpm test",
  "",
  " RUN  the gift cards",
  " \u001b[31mFAIL\u001b[0m  src/payment/giftCard.test.ts > pays for shipping",
  "AssertionError: expected 12.5 to equal 17.4",
  "    at src/payment/giftCard.test.ts:41:12",
  "",
  " Tests  1 failed | 86 passed (87)",
  "Error: Process completed with exit code 1.",
]
  .map((line, index) => `2026-12-31T10:00:${10 + index}.1234567Z ${line}`)
  .join("\n")

const CART_PATCH = `@@ -12,9 +12,12 @@ export const readCart = (storage: Storage): Cart => {
   const saved = storage.getItem("cart")
   if (saved === null) return emptyCart
   const { lines } = JSON.parse(saved)
-  return { lines, discount: null }
+  const code = storage.getItem("discount")
+  // The code is checked again: it may have ended since.
+  const discount = code === null ? null : checkDiscount(code, lines)
+  return { lines, discount }
 }
 
-export const saveCart = (storage: Storage, { lines }: Cart) => {
+export const saveCart = (storage: Storage, { lines, discount }: Cart) => {
   storage.setItem("cart", JSON.stringify({ lines }))
+  if (discount !== null) storage.setItem("discount", discount.code)
 }`
const CART_TEST_PATCH = `@@ -30,3 +30,9 @@ describe("the cart", () => {
     assert.deepStrictEqual(readCart(storage).lines, lines)
   })
+
+  it("keeps its discount when the page is loaded again", () => {
+    const storage = new FakeStorage()
+    saveCart(storage, { lines, discount: SPRING })
+    assert.strictEqual(readCart(storage).discount?.code, "SPRING")
+  })
 })`
const DATE_PATCH = `@@ -4,8 +4,11 @@ export const Summary = ({ cart, carrier }: SummaryProps) => (
   <section>
     <Lines lines={cart.lines} />
+    <p>
+      Delivered on <Day at={carrier.deliveredAt} />
+    </p>
     <Total cart={cart} />
   </section>
 )`
const CARRIER_PATCH = `@@ -1,6 +1,8 @@
 import { askCarrier } from "./api.ts"
+import { cachedFor } from "./cache.ts"
 
-export const deliveryOf = (cart: Cart) => askCarrier(cart.lines, cart.address)
+export const deliveryOf = cachedFor("10 minutes", (cart: Cart) =>
+  askCarrier(cart.lines, cart.address),
+)`
const GIFT_PATCH = `@@ -18,5 +18,5 @@ export const pay = (order: Order, card: GiftCard) => {
-  const due = order.lines
+  const due = order.lines + order.shipping
   const paid = Math.min(card.balance, due)
   return { ...order, due: due - paid }
 }`

type Seed = Partial<FakePull> & {
  readonly number: number
  readonly title: string
  readonly by: typeof ME
  readonly branch: string
  readonly hours: number
}

export const seedPulls = (url: string): Array<FakePull> => {
  const pull = (
    { by, branch, hours, files = [], ...over }: Seed,
    name: string = REPOSITORIES[0].name,
  ): FakePull => ({
    id: `PR-${over.number}`,
    body: "",
    url: `${url}/${OWNER}/${name}/pull/${over.number}`,
    state: "OPEN",
    isDraft: false,
    viewerDidAuthor: by === ME,
    author: by,
    repository: repository(url, name),
    headRefName: branch,
    isCrossRepository: false,
    baseRefName: "main",
    headRefOid: `${over.number}c0ffee`,
    reviewDecision: "APPROVED",
    mergeable: "MERGEABLE",
    additions: files.reduce((sum, { additions }) => sum + additions, 0),
    deletions: files.reduce((sum, { deletions }) => sum + deletions, 0),
    createdAt: ago(hours + 20),
    updatedAt: ago(hours),
    reviewRequests: { nodes: [] },
    latestOpinionatedReviews: { nodes: [] },
    reviewThreads: { nodes: [] },
    commits: checks("SUCCESS", "SUCCESS", "SUCCESS"),
    comments: { nodes: [] },
    reviews: { nodes: [] },
    files,
    ...over,
  })
  return [
    pull({
      number: 41,
      title: "Keep the discount when the cart is loaded again",
      by: GRACE,
      branch: "keep-discount",
      hours: 1,
      body: "The cart was saved without its discount, so a refresh lost it.\n\n- The code is saved next to the lines\n- It is **checked again** when the cart is read: it may have ended\n\nFixes SHOP-101.",
      reviewDecision: "REVIEW_REQUIRED",
      reviewRequests: { nodes: [{ requestedReviewer: ME }] },
      files: [
        { filename: "src/cart/storage.ts", additions: 6, deletions: 2, patch: CART_PATCH },
        {
          filename: "src/cart/storage.test.ts",
          additions: 6,
          deletions: 0,
          patch: CART_TEST_PATCH,
        },
      ],
      comments: {
        nodes: [
          {
            id: "C-1",
            author: ALAN,
            body: "Does it also cover a code that ended in between?",
            createdAt: ago(3),
          },
        ],
      },
      reviews: {
        nodes: [
          {
            id: "RV-1",
            author: GRACE,
            body: "",
            createdAt: ago(2),
            state: "COMMENTED",
            comments: {
              nodes: [
                {
                  id: "RC-1",
                  author: GRACE,
                  body: "It does: the code is checked here, with the lines of today.",
                  createdAt: ago(2),
                  path: "src/cart/storage.ts",
                  line: 17,
                  fullDatabaseId: "9001",
                  diffHunk: CART_PATCH.split("\n").slice(0, 8).join("\n"),
                  replyTo: null,
                },
              ],
            },
          },
        ],
      },
    }),
    pull({
      number: 42,
      title: "Show the delivery date before payment",
      by: ME,
      branch: "delivery-date",
      hours: 2,
      body: "The date is in the answer of the carrier already: the summary shows it.",
      files: [
        { filename: "src/checkout/Summary.tsx", additions: 3, deletions: 0, patch: DATE_PATCH },
      ],
      reviews: {
        nodes: [
          {
            id: "RV-2",
            author: GRACE,
            body: "Short and clear.",
            createdAt: ago(3),
            state: "APPROVED",
            comments: { nodes: [] },
          },
        ],
      },
    }),
    pull({
      number: 43,
      title: "Ask the carrier once for each cart",
      by: ME,
      branch: "carrier-cache",
      baseRefName: "delivery-date",
      hours: 2.5,
      files: [
        { filename: "src/checkout/delivery.ts", additions: 4, deletions: 1, patch: CARRIER_PATCH },
      ],
    }),
    pull({
      number: 39,
      title: "Pay for shipping with a gift card",
      by: ME,
      branch: "gift-card-shipping",
      hours: 6,
      commits: checks("SUCCESS", "FAILURE", "SUCCESS"),
      files: [
        { filename: "src/payment/giftCard.ts", additions: 1, deletions: 1, patch: GIFT_PATCH },
      ],
    }),
    pull({
      number: 44,
      title: "Close a shop for holidays",
      by: ALAN,
      branch: "holidays",
      hours: 8,
      isDraft: true,
      reviewDecision: null,
    }),
    pull({
      number: 38,
      title: "Serve product images as AVIF",
      by: ME,
      branch: "avif",
      hours: 30,
      state: "MERGED",
    }),
    pull(
      {
        number: 12,
        title: "Count an order once on the day of its refund",
        by: ALAN,
        branch: "refunds",
        hours: 11,
        mergeable: "CONFLICTING",
        reviewDecision: "REVIEW_REQUIRED",
      },
      REPOSITORIES[1].name,
    ),
  ]
}

export const seedIssues = (url: string): Array<FakeIssue> => {
  const issue = (
    number: number,
    title: string,
    hours: number,
    { name = "shop", ...over }: Partial<FakeIssue> & { readonly name?: string } = {},
  ): FakeIssue => ({
    id: `I-${number}`,
    number,
    title,
    body: "",
    url: `${url}/${OWNER}/${name}/issues/${number}`,
    state: "OPEN",
    stateReason: null,
    createdAt: ago(hours + 30),
    updatedAt: ago(hours),
    repository: repository(url, name),
    assignees: { nodes: [] },
    labels: { nodes: [] },
    milestone: null,
    comments: { nodes: [] },
    waitsFor: [],
    closedBy: [],
    ...over,
  })
  return [
    issue(36, "The build warns about an old browser list", 4, {
      assignees: { nodes: [ME] },
      labels: { nodes: [{ name: "build" }] },
      milestone: {
        title: "Spring cleaning",
        url: `${url}/${OWNER}/shop/milestone/3`,
        state: "OPEN",
      },
      body: "`browserslist` was last updated a year ago.",
      waitsFor: [37, 35],
      closedBy: [43],
    }),
    issue(37, "Say how to run the shop without a carrier", 26, {
      labels: { nodes: [{ name: "documentation" }] },
    }),
    issue(11, "The export fails on an empty day", 15, {
      name: "reports",
      labels: { nodes: [{ name: "bug" }] },
    }),
    issue(35, "Update the type checker", 60, { state: "CLOSED", stateReason: "COMPLETED" }),
  ]
}

export const BRANCHES = ["main", "search-synonyms", "faster-search"]
