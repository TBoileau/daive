import type { SchemaFields } from "@daive/sdk/schema"
import { STORE_STARTS } from "./storeStarters.ts"
import { STARTERS, type Template } from "./template.ts"

const text = (name: string, required = true) => ({
  ...{ name, required, type: { kind: "text" } as const },
})
const LIST_FIELDS: SchemaFields = [
  text("title"),
  {
    ...{ name: "rows", required: true },
    type: {
      kind: "list",
      of: {
        kind: "object",
        fields: [
          text("name"),
          text("detail", false),
          {
            name: "tone",
            required: true,
            type: { kind: "choice", options: ["good", "bad", "neutral"] },
          },
        ],
      },
    },
  },
]

const LIST = `import type { Props } from "daive:template"

const COLORS = {
  good: "var(--daive-success)",
  bad: "var(--daive-danger)",
  neutral: "var(--daive-text-tertiary)",
}

export default function List({ data }: Props) {
  if (data === null) return <p>Nothing to show yet.</p>
  return (
    <section style={{ display: "grid", gap: 12 }}>
      <h2>{data.title}</h2>
      {data.rows.map((row) => (
        <article
          key={row.name}
          style={{
            padding: "10px 14px",
            borderRadius: 10,
            border: "1px solid var(--daive-border)",
            borderLeft: \`3px solid \${COLORS[row.tone]}\`,
          }}
        >
          <strong>{row.name}</strong>
          {row.detail === undefined ? null : (
            <div style={{ color: "var(--daive-text-secondary)" }}>{row.detail}</div>
          )}
        </article>
      ))}
    </section>
  )
}
`

const FORM = `import type { Props } from "daive:template"
import { useState } from "react"

/** \`run\` starts the script of the page: here with \`{ words }\`. */
export default function Form({ data, running, run }: Props) {
  const [words, setWords] = useState("")
  return (
    <form
      style={{ display: "grid", gap: 12 }}
      onSubmit={(event) => {
        event.preventDefault()
        run({ words })
      }}
    >
      <label>
        Words <input required value={words} onChange={(event) => setWords(event.target.value)} />
      </label>
      <button disabled={running}>{running ? "At work" : "Start"}</button>
      {data === null ? null : <p>{data.answer}</p>}
    </form>
  )
}
`

type Start = Pick<Template, "kind" | "fields" | "example" | "catalog" | "source" | "icon">

/** What a new template may start from: each works as it is. */
export const STARTS: Readonly<
  Record<"view" | "list" | "form" | "text" | "report" | keyof typeof STORE_STARTS, Start>
> = {
  ...STORE_STARTS,
  view: { kind: "view", icon: null, ...STARTERS.view },
  list: {
    ...{ kind: "view", icon: "list-checks", source: LIST, catalog: null },
    fields: LIST_FIELDS,
    example: {
      title: "Checks",
      rows: [
        { name: "Types", detail: "No error", tone: "good" },
        { name: "Tests", detail: "2 of 48 fail", tone: "bad" },
        { name: "Coverage", tone: "neutral" },
      ],
    },
  },
  form: {
    ...{ kind: "view", icon: "search", source: FORM, catalog: null },
    fields: [text("answer")],
    example: { answer: "What the script answered." },
  },
  text: { kind: "text", icon: null, ...STARTERS.text },
  report: {
    ...{ kind: "text", icon: "file-text", catalog: null },
    fields: [
      ...[text("title"), text("summary")],
      {
        ...{ name: "points", required: true },
        type: {
          kind: "list",
          of: { kind: "object", fields: [text("name"), text("detail", false)] },
        },
      },
    ],
    example: {
      title: "Week 12",
      summary: "Two releases, nothing to repair.",
      points: [{ name: "Search", detail: "twice as fast" }, { name: "Settings" }],
    },
    source: `# {{ title }}

{{ summary }}

{{#points}}
- **{{ name }}**{{#detail}}: {{ . }}{{/detail}}
{{/points}}
`,
  },
}
export type StartId = keyof typeof STARTS
