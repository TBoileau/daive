import { FolderGit2, KeyRound } from "lucide-react"
import { useState } from "react"
import { expect, fn } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import {
  Field,
  Form,
  FormActionBar,
  FormSection,
  Input,
  IssueList,
  SectionStatus,
  Textarea,
} from "../../src/index.ts"
import { Specimens } from "../support/Hold.tsx"

const save = fn()

const meta = preview.meta({
  title: "Forms/Form",
  component: Form,
  subcomponents: { FormSection, FormActionBar, SectionStatus, IssueList },
  args: { onSubmit: () => {}, children: null, "aria-label": "Project" },
  parameters: { controls: { exclude: ["children"] } },
  beforeEach: () => {
    save.mockClear()
  },
  render: function Render(args) {
    const [name, setName] = useState("api")
    const [kept, setKept] = useState("api")
    const store = () => {
      save(name)
      setKept(name)
    }
    return (
      <Form {...args} onSubmit={store}>
        <FormSection
          id="identity"
          title="Identity"
          description="How it shows in the lists."
          icon={FolderGit2}
          variant="card"
          status={name === "" ? { issues: 1 } : "done"}
        >
          <Field label="Name" required error={name === "" ? "Give it a name." : undefined}>
            {(ids) => (
              <Input
                id={ids.id}
                aria-describedby={ids.describedBy}
                invalid={ids.invalid}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            )}
          </Field>
        </FormSection>
        <FormSection
          id="notes"
          title="Notes"
          icon={KeyRound}
          variant="card"
          optional
          status="empty"
          docs={<p>What one should know before working in it.</p>}
        >
          <Field label="Notes">
            {(ids) => <Textarea id={ids.id} aria-describedby={ids.describedBy} rows={3} />}
          </Field>
        </FormSection>
        <FormActionBar
          persistent
          dirty={name !== kept}
          issueCount={name === "" ? 1 : 0}
          idleHint="Everything is saved."
          onSave={store}
          onDiscard={() => setName(kept)}
        />
      </Form>
    )
  },
})

export const Default = meta.story({})

Default.test("saves what changed, or puts it back", async ({ canvas, userEvent }) => {
  const field = canvas.getByRole("textbox", { name: /Name/ })
  await userEvent.type(field, "-v2")
  // Twice: what was typed is not lost by a slip.
  await userEvent.click(canvas.getByRole("button", { name: /discard/i }))
  await userEvent.click(canvas.getByRole("button", { name: /discard/i }))
  await expect(field).toHaveValue("api")
  await userEvent.type(field, "-v3")
  await userEvent.click(canvas.getByRole("button", { name: /^save/i }))
  await expect(save).toHaveBeenCalledWith("api-v3")
})

export const Statuses = meta.story({
  render: () => (
    <Specimens
      items={[
        ["done", <SectionStatus key="d" status="done" />],
        ["pending", <SectionStatus key="p" status="pending" />],
        ["empty", <SectionStatus key="e" status="empty" />],
        ["issues", <SectionStatus key="i" status={{ issues: 2 }} />],
      ]}
    />
  ),
})
export const ActionBarStates = meta.story({
  // A page has one bar, a landmark; here they are four.
  parameters: { a11y: { config: { rules: [{ id: "landmark-unique", enabled: false }] } } },
  render: () => (
    <div className="flex flex-col gap-6 [&>*]:static!">
      <FormActionBar dirty onSave={save} onDiscard={() => {}} />
      <FormActionBar dirty pending onSave={save} onDiscard={() => {}} />
      <FormActionBar dirty error="The disk is full." onSave={save} onDiscard={() => {}} />
      <FormActionBar
        dirty
        issueCount={2}
        onShowIssues={() => {}}
        onSave={save}
        onDiscard={() => {}}
      />
    </div>
  ),
})
export const Issues = meta.story({
  render: () => <IssueList issues={["The name is missing.", "The folder does not exist."]} />,
})
