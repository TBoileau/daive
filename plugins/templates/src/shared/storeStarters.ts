import type { Template } from "./template.ts"

type Start = Pick<Template, "kind" | "fields" | "example" | "source" | "icon"> & {
  readonly catalog: NonNullable<Template["catalog"]>
}

const MILESTONE = `import type { Props } from "daive:template"

const muted = { color: "var(--daive-text-secondary)" }

/** \`data\` has what it reads by the name of each, its inputs in \`data.inputs\`. */
export default function Milestone({ data }: Props) {
  const done = data.all.filter((issue) => issue.over).length
  const share = data.all.length === 0 ? 0 : Math.round((100 * done) / data.all.length)
  return (
    <section style={{ display: "grid", gap: 20 }}>
      <header style={{ display: "grid", gap: 8 }}>
        <h2 style={{ margin: 0 }}>{data.inputs.milestone}</h2>
        <div
          role="progressbar"
          aria-label="Progress"
          aria-valuenow={share}
          style={{ height: 8, borderRadius: 4, background: "var(--daive-border)" }}
        >
          <div
            style={{
              width: \`\${share}%\`,
              height: "100%",
              borderRadius: 4,
              background: "var(--daive-success)",
            }}
          />
        </div>
        <span style={muted}>
          {done} of {data.all.length} done
        </span>
      </header>
      <Items title={\`Issues of \${data.inputs.assignee}\`} items={data.issues} state="state" />
      <Items title={\`Pull requests of \${data.inputs.author}\`} items={data.pulls} state="stage" />
    </section>
  )
}

interface ItemsProps {
  title: string
  items: ReadonlyArray<{
    readonly id: string
    readonly title: string
    readonly href: string
    readonly words: Readonly<Record<string, string>>
  }>
  state: string
}

function Items({ title, items, state }: ItemsProps) {
  return (
    <div>
      <h3>{title}</h3>
      {items.length === 0 ? <p style={muted}>None</p> : null}
      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 6 }}>
        {items.map((item) => (
          <li key={item.id} style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
            <a href={item.href}>{item.title}</a>
            <span style={{ ...muted, whiteSpace: "nowrap" }}>{item.words[state]}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
`

const ITEM = `import type { Props } from "daive:template"
import { useState } from "react"

/** \`act\` asks Daive to do one of its actions. I say yes before anything is done. */
export default function Issue({ data, running, done, act }: Props) {
  const [issue] = data.issue
  if (issue === undefined) return <p>This issue is not there any more.</p>
  return (
    <section style={{ display: "grid", gap: 12 }}>
      <a href={issue.href}>
        <strong>{issue.title}</strong>
      </a>
      <span style={{ color: "var(--daive-text-secondary)" }}>
        {[issue.words.status, issue.words.priority, issue.words.assignee]
          .filter(Boolean)
          .join(" · ")}
      </span>
      {data.pulls.map((pull) => (
        <a key={pull.id} href={pull.href}>
          {pull.title}, {pull.words.stage}
        </a>
      ))}
      {/* Another key is another form: it is empty again once the comment is written. */}
      <Comment
        key={done}
        disabled={running}
        onSend={(body) => act("issues.comment", { id: issue.id, body })}
      />
    </section>
  )
}

interface CommentProps {
  disabled: boolean
  onSend: (body: string) => void
}

function Comment({ disabled, onSend }: CommentProps) {
  const [body, setBody] = useState("")
  return (
    <form
      style={{ display: "flex", gap: 8, margin: 0 }}
      onSubmit={(event) => {
        event.preventDefault()
        onSend(body)
      }}
    >
      <input
        required
        aria-label="Comment"
        placeholder="Comment"
        style={{ flex: 1, minWidth: 0 }}
        value={body}
        onChange={(event) => setBody(event.target.value)}
      />
      <button disabled={disabled}>Comment</button>
    </form>
  )
}
`

const ISSUES = "issues.issues"
const PULLS = "pull-requests.pulls"
const COUNTED = { field: "state", operator: "isNot", values: ["canceled"] } as const
const IN_MILESTONE = [
  { field: "milestone", operator: "is", values: ["{{ milestone }}"] },
  { field: "project", operator: "is", values: ["{{ project }}"] },
] as const

const NOTHING = { fields: [], example: {} }

/** What a new template filled by the stores may start from. */
export const STORE_STARTS: Readonly<Record<"milestone" | "item" | "digest", Start>> = {
  milestone: {
    ...{ ...NOTHING, kind: "view", icon: "milestone", source: MILESTONE },
    catalog: {
      when: "To follow a milestone: its progress, the issues of someone and their pull requests.",
      inputs: [
        {
          ...{ name: "milestone", label: "Milestone", kind: "value" },
          ...{ store: ISSUES, field: "milestone" },
        },
        // Two projects may each have a "Beta": a space says which.
        {
          ...{ name: "project", label: "Project", kind: "value", optional: true },
          ...{ store: ISSUES, field: "project" },
        },
        {
          ...{ name: "assignee", label: "Linear user", kind: "reference", of: "linear-user" },
          once: true,
        },
        {
          ...{ name: "author", label: "GitHub user", kind: "reference", of: "github-user" },
          once: true,
        },
      ],
      reads: [
        { name: "all", store: ISSUES, conditions: [...IN_MILESTONE, COUNTED], most: 1000 },
        {
          ...{ name: "issues", store: ISSUES },
          conditions: [
            ...IN_MILESTONE,
            COUNTED,
            { field: "assignee", operator: "is", values: ["{{ assignee }}"] },
          ],
        },
        {
          ...{ name: "pulls", store: PULLS, tiedTo: "all" },
          conditions: [{ field: "author", operator: "is", values: ["{{ author }}"] }],
        },
      ],
      actions: [],
      size: { w: 8, h: 8 },
    },
  },
  item: {
    ...{ ...NOTHING, kind: "view", icon: "message-square", source: ITEM },
    catalog: {
      when: "To follow an issue and comment on it in a small space.",
      inputs: [{ name: "issue", label: "Issue", kind: "reference", of: "issue" }],
      reads: [
        { name: "issue", store: ISSUES, id: "{{ issue }}" },
        { name: "pulls", store: PULLS, tiedTo: "issue" },
      ],
      actions: ["issues.comment"],
      size: { w: 4, h: 4 },
    },
  },
  digest: {
    ...{ ...NOTHING, kind: "text", icon: "list" },
    catalog: {
      when: "To say in a few lines what is left to do.",
      inputs: [{ name: "view", label: "View", kind: "view", store: ISSUES, optional: true }],
      reads: [
        {
          ...{ name: "issues", store: ISSUES, view: "{{ view }}", most: 20 },
          conditions: [{ field: "state", operator: "isNot", values: ["done", "canceled"] }],
        },
      ],
      actions: [],
      size: { w: 6, h: 4 },
    },
    source: `**{{ totals.issues }}** left to do

{{#issues}}
- [{{ title }}]({{ href }}): {{ words.status }}
{{/issues}}
`,
  },
}
