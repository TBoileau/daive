import type { useSortable } from "@dnd-kit/sortable"
import type { CSSProperties } from "react"

/** Nothing for dnd-kit to say: who uses it says it, in its own words. */
export const SILENT = {
  onDragStart: () => undefined,
  onDragOver: () => undefined,
  onDragEnd: () => undefined,
  onDragCancel: () => undefined,
}

/** Where what is dragged is drawn, on whole pixels: text between two is blurred. */
export const sortableStyle = ({
  transform,
  transition,
}: Pick<ReturnType<typeof useSortable>, "transform" | "transition">): CSSProperties => ({
  transform:
    transform === null
      ? undefined
      : `translate3d(${Math.round(transform.x)}px, ${Math.round(transform.y)}px, 0)`,
  transition,
})
