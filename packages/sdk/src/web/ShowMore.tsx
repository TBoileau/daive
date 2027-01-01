import { Button } from "@daive/ui"
import { useT } from "@daive/ui/i18n/react"
import { type ReactNode, useEffect, useRef, useState } from "react"
import { SdkMessages } from "./messages.ts"

const STEP = 50

/** A long list, drawn a part at a time. */
export const ShowMore = <Item,>({
  items,
  children,
}: {
  readonly items: ReadonlyArray<Item>
  /** Draws them as the `li` of one list. */
  readonly children: (some: ReadonlyArray<Item>) => ReactNode
}) => {
  const t = useT(SdkMessages)
  const root = useRef<HTMLDivElement>(null)
  const [most, setMost] = useState(STEP)
  useEffect(() => {
    // The button moves, or goes: who uses a keyboard goes on from the first row it brought.
    if (most > STEP) root.current?.querySelectorAll("li")[most - STEP]?.querySelector("a")?.focus()
  }, [most])
  return (
    <div ref={root} className="flex flex-col gap-4">
      {children(items.slice(0, most))}
      {items.length <= most ? null : (
        <Button variant="ghost" className="self-center" onClick={() => setMost(most + STEP)}>
          {t("showMore", { count: items.length - most })}
        </Button>
      )}
    </div>
  )
}
