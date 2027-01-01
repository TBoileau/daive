import { closestCenter, DndContext, PointerSensor, useSensor, useSensors } from "@dnd-kit/core"
import { rectSortingStrategy, SortableContext, useSortable } from "@dnd-kit/sortable"
import { GripVertical } from "lucide-react"
import {
  type KeyboardEvent,
  type ReactNode,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import { cx, focusRing } from "../internal/cx.ts"
import { useT } from "../internal/i18n.tsx"
import { SILENT, sortableStyle } from "../internal/sortable.ts"
import { useReducedMotion } from "../internal/useReducedMotion.ts"
import { useWidth } from "../internal/useWidth.ts"
import { ComponentsMessages } from "../messages.ts"
import { columnsFor, movedTile, roomFor } from "./wallModel.ts"

export interface WallProps<T> {
  readonly tiles: ReadonlyArray<T>
  readonly getKey: (tile: T) => string
  /** What a tile is called, on its grip and when it moves. */
  readonly nameOf: (tile: T) => string
  /**
   * Usually a `SessionTile`, given its grip. What is live in a tile is best read by a component of
   * its own: the wall draws all of its tiles again when `tiles` changes.
   */
  readonly renderTile: (tile: T, parts: { readonly grip: ReactNode }) => ReactNode
  /** `auto`: as many as read well in the room there is. */
  readonly columns?: "auto" | 1 | 2 | 3 | 4 | undefined
  /** The tile that takes the whole wall, by its key. The others stay as they are behind it. */
  readonly expanded?: string | null | undefined
  /** The keys in their new order. */
  readonly onReorder: (keys: ReadonlyArray<string>) => void
  readonly "aria-label": string
  readonly className?: string | undefined
}

/**
 * Several live things side by side, in the order one gives them: by the grip, or on it with the
 * arrows. It fills its parent, and scrolls once its tiles have no room left to be read.
 */
export const Wall = <T,>({
  tiles,
  getKey,
  nameOf,
  renderTile,
  columns = "auto",
  expanded = null,
  onReorder,
  className,
  ...aria
}: WallProps<T>) => {
  const t = useT(ComponentsMessages)
  const reduced = useReducedMotion()
  const helpId = useId()
  const box = useRef<HTMLUListElement | null>(null)
  const room = useWidth(box, roomFor)
  const [said, setSaid] = useState("")
  const refocus = useRef<string | null>(null)
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }))
  const keys = tiles.map(getKey)
  const nameOfKey = (key: string) => {
    const tile = tiles.find((one) => getKey(one) === key)
    return tile === undefined ? key : nameOf(tile)
  }
  const shown = expanded !== null && keys.includes(expanded) ? expanded : null
  const count = columnsFor(columns, tiles.length, room)

  // A tile that moved is the same node elsewhere: a browser may take the focus off it.
  useLayoutEffect(() => {
    const key = refocus.current
    if (key === null) return
    refocus.current = null
    box.current?.querySelector<HTMLElement>(`[data-grip="${CSS.escape(key)}"]`)?.focus()
  })

  // The expanded tile lies at the top of what scrolls.
  const covered = shown !== null
  useLayoutEffect(() => {
    const list = box.current
    if (list === null || !covered) return
    const before = list.scrollTop
    list.scrollTop = 0
    return () => {
      list.scrollTop = before
    }
  }, [covered])

  const move = (key: string, to: number) => {
    const next = movedTile(keys, key, to)
    if (next === null) return
    setSaid(
      t("wallMoved", { name: nameOfKey(key), position: next.indexOf(key) + 1, total: keys.length }),
    )
    refocus.current = key
    onReorder(next)
  }
  const onKeyDown = (event: KeyboardEvent, key: string) => {
    const at = keys.indexOf(key)
    const to = {
      ArrowLeft: at - 1,
      ArrowRight: at + 1,
      ArrowUp: at - count,
      ArrowDown: at + count,
    }[event.key]
    if (to === undefined) return
    event.preventDefault()
    move(key, to)
  }
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      // The wall says it in its own words.
      accessibility={{
        announcements: SILENT,
        screenReaderInstructions: { draggable: "" },
      }}
      onDragEnd={({ active, over }) => {
        if (over !== null && over.id !== active.id) {
          move(String(active.id), keys.indexOf(String(over.id)))
        }
      }}
    >
      <span id={helpId} hidden>
        {t("wallHelp")}
      </span>
      <SortableContext items={keys} strategy={rectSortingStrategy}>
        <ul
          ref={box}
          aria-label={aria["aria-label"]}
          className={cx(
            "relative grid h-full min-h-0 auto-rows-[minmax(18rem,1fr)] gap-3",
            shown === null ? "overflow-y-auto" : "overflow-hidden",
            className,
          )}
          style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
        >
          {tiles.map((tile) => {
            const key = getKey(tile)
            return (
              <Seat
                key={key}
                id={key}
                name={nameOf(tile)}
                helpId={helpId}
                reduced={reduced}
                expanded={shown === key}
                behind={shown !== null && shown !== key}
                onKeyDown={(event) => onKeyDown(event, key)}
              >
                {(grip) => renderTile(tile, { grip })}
              </Seat>
            )
          })}
        </ul>
      </SortableContext>
      <span role="status" className="sr-only">
        {said}
      </span>
    </DndContext>
  )
}

const Seat = ({
  id,
  name,
  helpId,
  reduced,
  expanded,
  behind,
  onKeyDown,
  children,
}: {
  readonly id: string
  readonly name: string
  readonly helpId: string
  readonly reduced: boolean
  readonly expanded: boolean
  /** Another tile covers it. */
  readonly behind: boolean
  readonly onKeyDown: (event: KeyboardEvent) => void
  readonly children: (grip: ReactNode) => ReactNode
}) => {
  const t = useT(ComponentsMessages)
  const sortable = useSortable({ id, ...(reduced ? { transition: null } : {}) })
  const onPointerDown = sortable.listeners?.onPointerDown
  // While one is dragged, every seat is drawn at each move: what it holds is not.
  const content = useMemo(
    () =>
      children(
        expanded ? null : (
          <button
            type="button"
            data-grip={id}
            aria-label={t("boardHandle", { name })}
            aria-describedby={helpId}
            onPointerDown={onPointerDown as never}
            onKeyDown={onKeyDown}
            className={cx(
              "flex size-6 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-tertiary hover:text-primary",
              focusRing,
            )}
          >
            <GripVertical aria-hidden className="size-4" />
          </button>
        ),
      ),
    [children, expanded, id, name, helpId, onPointerDown, onKeyDown, t],
  )
  return (
    <li
      ref={sortable.setNodeRef}
      inert={behind}
      style={sortableStyle(sortable)}
      className={cx(
        "min-h-0 min-w-0",
        // Its work goes on, and nothing of it is drawn.
        behind && "invisible",
        expanded && "absolute inset-0 z-10",
        sortable.isDragging && "z-20 opacity-80",
      )}
    >
      {content}
    </li>
  )
}
