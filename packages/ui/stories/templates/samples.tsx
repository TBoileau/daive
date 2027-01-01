import { Gauge, GitPullRequest, ListChecks, ListTodo, StickyNote } from "lucide-react"
import { Generic, type GenericContent } from "../../src/content/index.ts"
import { type PickedTemplate, TemplateFrame } from "../../src/index.ts"

export interface Sample extends PickedTemplate {
  readonly content: GenericContent
}

export const SAMPLES: ReadonlyArray<Sample> = [
  {
    ...{ id: "issues", name: "List of issues", from: "Issues", shows: "A view of issues" },
    ...{ icon: ListTodo, description: "My issues, with their state and who has them." },
    content: {
      type: "list",
      items: [
        {
          title: "The cart loses its discount",
          detail: "SHOP-101",
          state: "In progress",
          tone: "working",
          href: "#a",
        },
        { title: "Pay in three times", detail: "SHOP-98", state: "To do", href: "#b" },
        {
          title: "Slow search on a phone",
          detail: "SHOP-95",
          state: "Blocked",
          tone: "danger",
          href: "#c",
        },
      ],
    },
  },
  {
    ...{ id: "checks", name: "Live checks", from: "Pull Requests", shows: "A Pull Request" },
    ...{ icon: ListChecks, tint: "emerald", description: "Each check as it goes." },
    content: {
      type: "steps",
      steps: [
        { title: "Types", state: "done", detail: "41 s" },
        { title: "Tests", state: "failed", detail: "2 of 201 fail" },
        { title: "Build", state: "working" },
        { title: "Preview", state: "waiting" },
      ],
    },
  },
  {
    ...{ id: "merged", name: "Merged each week", from: "Pull Requests" },
    ...{ icon: GitPullRequest, tint: "indigo" },
    content: {
      type: "chart",
      kind: "bar",
      categories: ["W48", "W49", "W50", "W51", "W52"],
      series: [{ name: "Merged", values: [4, 9, 6, 12, 7] }],
    },
  },
  {
    ...{ id: "quota", name: "Quota", from: "Daive", icon: Gauge, tint: "amber" },
    content: {
      type: "number",
      ...{ value: 62, unit: "%", label: "of the five hours", better: "down" },
      history: [18, 31, 40, 62],
    },
  },
  {
    ...{ id: "note", name: "Quick note", from: "Daive", icon: StickyNote, tint: "rose" },
    content: { type: "text", text: "Ship the **discount** fix first, then look at the search." },
  },
]

export const sampleOf = (id: string) => {
  const found = SAMPLES.find((one) => one.id === id)
  if (found === undefined) throw new Error(`No sample ${id}`)
  return found
}

export const SampleFrame = ({ id }: { readonly id: string }) => {
  const { name, icon, tint, content } = sampleOf(id)
  return (
    <TemplateFrame
      title={name}
      icon={icon}
      tint={tint}
      state={{ _tag: "Ready", value: content }}
      errorTitle="It could not be read"
      padding={content.type === "list" ? "none" : "md"}
      href="#page"
    >
      {(value) => <Generic content={value} label={name} />}
    </TemplateFrame>
  )
}
