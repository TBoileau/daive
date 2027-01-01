import { CodeBlock, Diff, diffHunks, ToolCallPart } from "@daive/ui"
import { memo } from "react"

const readInput = (input: string): Readonly<Record<string, unknown>> => {
  try {
    const read: unknown = JSON.parse(input)
    return typeof read !== "object" || read === null ? {} : { ...read }
  } catch {
    // It was too long, and cut.
    return {}
  }
}

/**
 * Whether a tool changed a file, and whether what it wrote was kept whole: a long one is cut.
 * `null` when it changed none.
 */
export const changeIn = ({
  tool,
  input,
}: {
  readonly tool: string
  readonly input: string
}): "whole" | "cut" | null => {
  if (tool !== "Edit" && tool !== "Write") return null
  return "file_path" in readInput(input) ? "whole" : "cut"
}

/** What the drawing of a tool does not show is said below it: I answer for all of it. */
const Others = ({ given }: { readonly given: Readonly<Record<string, unknown>> }) =>
  Object.keys(given).length === 0 ? null : (
    <CodeBlock code={JSON.stringify(given, null, 2)} language="json" maxLines={30} wrap />
  )

/** What a tool is given, as one reads it best: a change of a file, a command, or its JSON. */
export const ToolInput = memo(function ToolInput({
  tool,
  input,
}: {
  readonly tool: string
  readonly input: string
}) {
  const given = readInput(input)
  const { file_path: file, ...about } = given
  const path = typeof file === "string" ? file : undefined
  if (tool === "Edit") {
    const { old_string: before, new_string: after, ...others } = about
    if (typeof before === "string" && typeof after === "string") {
      return (
        <div className="flex flex-col gap-2">
          <Diff path={path} hunks={diffHunks(before, after)} numbered={false} wrap />
          <Others given={others} />
        </div>
      )
    }
  }
  if (tool === "Write") {
    const { content, ...others } = about
    if (typeof content === "string") {
      return (
        <div className="flex flex-col gap-2">
          <CodeBlock code={content} filename={path} maxLines={30} wrap />
          <Others given={others} />
        </div>
      )
    }
  }
  if (tool === "Bash") {
    // What Claude says of it changes nothing in what it does.
    const { command, description: _, ...others } = given
    if (typeof command === "string") {
      return (
        <div className="flex flex-col gap-2">
          <CodeBlock code={command} language="sh" wrap />
          <Others given={others} />
        </div>
      )
    }
  }
  return <CodeBlock code={input} language="json" maxLines={30} wrap />
})

/** What a tool was given and what it gave. */
export const ToolDetail = ({
  tool,
  input,
  output,
}: {
  readonly tool: string
  readonly input: string
  readonly output: string
}) => (
  <>
    <ToolCallPart part="input">
      <ToolInput tool={tool} input={input} />
    </ToolCallPart>
    {output === "" ? null : (
      <ToolCallPart part="output">
        <CodeBlock code={output} maxLines={20} wrap bare />
      </ToolCallPart>
    )}
  </>
)
