import { type ReactNode, useState } from "react"

/** Keeps the value of a controlled component, so that a story of it can be used. */
export const Hold = <A,>({
  initial,
  children,
}: {
  readonly initial: A
  readonly children: (value: A, set: (value: A) => void) => ReactNode
}) => {
  const [value, setValue] = useState(initial)
  return children(value, setValue)
}

/** Examples side by side, each under its name. */
export const Specimens = ({
  items,
  column = false,
}: {
  readonly items: ReadonlyArray<readonly [name: string, node: ReactNode]>
  readonly column?: boolean
}) => (
  <div className={column ? "flex flex-col gap-6" : "flex flex-wrap items-start gap-x-8 gap-y-6"}>
    {items.map(([name, node]) => (
      <div key={name} className="flex min-w-0 flex-col gap-2">
        <span className="text-caption text-tertiary">{name}</span>
        <div className="flex flex-wrap items-center gap-2">{node}</div>
      </div>
    ))}
  </div>
)
