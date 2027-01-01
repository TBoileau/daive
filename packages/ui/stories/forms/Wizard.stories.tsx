import { Bot, FileText } from "lucide-react"
import { useState } from "react"
import { expect, fn } from "storybook/test"
import preview from "../../.storybook/preview.tsx"
import {
  EditorLayout,
  Field,
  FormActionBar,
  Input,
  PreviewCard,
  Step,
  Steps,
  Textarea,
  useWizard,
  Wizard,
} from "../../src/index.ts"

const done = fn()

const meta = preview.meta({
  title: "Forms/Wizard",
  component: Wizard,
  subcomponents: { EditorLayout, PreviewCard, Steps, Step },
  parameters: { layout: "fullscreen", controls: { include: ["intent", "responsive"] } },
  args: {
    steps: [],
    current: "identity",
    onStep: () => {},
    intent: "create",
    footer: () => null,
  },
  beforeEach: () => {
    done.mockClear()
  },
  render: function Render(args) {
    const wizard = useWizard(["identity", "work", "review"], null)
    const [name, setName] = useState("review")
    const [text, setText] = useState("")
    return (
      <div className="p-6">
        <Wizard
          {...wizard}
          intent={args.intent}
          responsive={args.responsive}
          aside={
            <PreviewCard title="What it will do">
              <Steps>
                <Step number={1} title="Read the change">
                  Its files and its description.
                </Step>
                <Step number={2} title="Write a review" muted={text === ""} />
              </Steps>
            </PreviewCard>
          }
          steps={[
            {
              id: "identity",
              title: "Identity",
              summary: name,
              sections: [
                {
                  id: "w-identity",
                  title: "Identity",
                  description: "How it is called.",
                  icon: FileText,
                  status: name === "" ? { issues: 1 } : "done",
                  children: (
                    <Field label="Name" error={name === "" ? "Give it a name." : undefined}>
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
                  ),
                },
              ],
            },
            {
              id: "work",
              title: "Work",
              description: "What it is asked.",
              summary: text,
              sections: [
                {
                  id: "w-work",
                  title: "Instructions",
                  icon: Bot,
                  status: text === "" ? "pending" : "done",
                  children: (
                    <Field label="Instructions">
                      {(ids) => (
                        <Textarea
                          id={ids.id}
                          aria-describedby={ids.describedBy}
                          value={text}
                          onChange={(event) => setText(event.target.value)}
                        />
                      )}
                    </Field>
                  ),
                },
              ],
            },
            { id: "review", title: "Review", description: "A last look before it exists." },
          ]}
          footer={({ previous, next, acts }) => (
            <FormActionBar
              persistent
              width="full"
              dirty={text !== ""}
              issueCount={name === "" ? 1 : 0}
              previous={previous}
              next={next}
              showSave={acts}
              saveLabel="Create"
              saveWhenClean
              onSave={done}
              onDiscard={() => setText("")}
            />
          )}
        />
      </div>
    )
  },
})

/** Long forms in steps; the last one sums them up. */
export const Create = meta.story({})

Create.test("goes to the end, then creates", async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole("button", { name: /^Next/ }))
  await userEvent.type(await canvas.findByRole("textbox", { name: "Instructions" }), "Be kind")
  await userEvent.click(canvas.getByRole("button", { name: /^Next/ }))
  await userEvent.click(await canvas.findByRole("button", { name: /^Create/ }))
  await expect(done).toHaveBeenCalledOnce()
})

/** What exists already: every step opens at once. */
export const Edit = meta.story({ args: { intent: "edit" } })
/** A form with what it will give beside it. */
export const WithPreview = meta.story({
  render: () => (
    <div className="p-6">
      <EditorLayout aside={<PreviewCard title="Preview">The result, as one writes.</PreviewCard>}>
        <Field label="Title">{(ids) => <Input id={ids.id} defaultValue="Weekly review" />}</Field>
      </EditorLayout>
    </div>
  ),
})
