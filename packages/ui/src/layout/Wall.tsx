import { closestCenter, DndContext, PointerSensor, useSensor, useSensors } from "@dnd-kit/core"
import { rectSortingStrategy, SortableContext, useSortable } from "@dnd-kit/sortable"
import { GripVertical, Maximize2, Minimize2 } from "lucide-react"
import { type KeyboardEvent, type ReactNode, useId, useLayoutEffect, useRef, useState } from "react"
import { cx, focusRing, focusRingInset } from "../internal/cx.ts"
import { useT } from "../internal/i18n.tsx"
import { present } from "../internal/present.ts"
import { useReducedMotion } from "../internal/useReducedMotion.ts"
import { useWidth } from "../internal/useWidth.ts"
import { ComponentsMessages } from "../messages.ts"
import { IconButton } from "../primitives/IconButton.tsx"
import { WorkingEdge } from "../primitives/WorkingEdge.tsx"
import { asksMe, StateMark, type WorkState } from "../sessions/StateMark.tsx"
import { columnsFor, movedTile } from "./wallModel.ts"

export interface WallProps<T> {
  readonly tiles: ReadonlyArray<T>
  readonly getKey: (tile: T) => string
  /** What a tile is called, on its grip and when it moves. */
  readonly nameOf: (tile: T) => string
  /** Usually a `WallTile`, given its grip. */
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
  const width = useWidth(box)
  const [said, setSaid] = useState("")
  const refocus = useRef<string | null>(null)
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }))
  const keys = tiles.map(getKey)
  const nameOfKey = (key: string) => {
    const tile = tiles.find((one) => getKey(one) === key)
    return tile === undefined ? key : nameOf(tile)
  }
  const shown = expanded !== null && keys.includes(expanded) ? expanded : null
  const count = columnsFor(columns, tiles.length, width)

  // A tile that moved is the same node elsewhere: a browser may take the focus off it.
  useLayoutEffect(() => {
    const key = refocus.current
    if (key === null) return
    refocus.current = null
    box.current?.querySelector<HTMLElement>(`[data-grip="${CSS.escape(key)}"]`)?.focus()
  })

  // The expanded tile lies at the top of what scrolls.
  const scrolled = useRef(0)
  const covered = shown !== null
  useLayoutEffect(() => {
    const list = box.current
    if (list === null || !covered) return
    scrolled.current = list.scrollTop
    list.scrollTop = 0
    return () => {
      list.scrollTop = scrolled.current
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
        announcements: {
          onDragStart: () => undefined,
          onDragOver: () => undefined,
          onDragEnd: () => undefined,
          onDragCancel: () => undefined,
        },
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
  const { transform } = sortable
  return (
    <li
      ref={sortable.setNodeRef}
      inert={behind}
      style={{
        transform:
          transform === null
            ? undefined
            : `translate3d(${Math.round(transform.x)}px, ${Math.round(transform.y)}px, 0)`,
        transition: sortable.transition,
      }}
      className={cx(
        "min-h-0 min-w-0",
        expanded && "absolute inset-0 z-10",
        sortable.isDragging && "z-20 opacity-80",
      )}
    >
      {children(
        expanded ? null : (
          <button
            type="button"
            data-grip={id}
            aria-label={t("boardHandle", { name })}
            aria-describedby={helpId}
            onPointerDown={sortable.listeners?.onPointerDown as never}
            onKeyDown={onKeyDown}
            className={cx(
              "flex size-6 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-tertiary hover:text-primary",
              focusRing,
            )}
          >
            <GripVertical aria-hidden className="size-4" />
          </button>
        ),
      )}
    </li>
  )
}

export interface WallTileProps {
  readonly title: string
  readonly href?: string | undefined
  readonly state: WorkState
  /** Where it works. */
  readonly place?: string | undefined
  readonly meta?: ReactNode
  /** The grip `Wall` gives. */
  readonly grip?: ReactNode
  /** In the header, before "Expand". */
  readonly actions?: ReactNode
  readonly expanded?: boolean | undefined
  readonly onExpandedChange?: ((expanded: boolean) => void) | undefined
  /** It fills the tile and scrolls on its own: a `Conversation`. */
  readonly children: ReactNode
  readonly className?: string | undefined
}

/** One live thing of a `Wall`: what it is, where it is, and what it says. */
export const WallTile = ({
  title,
  href,
  state,
  place,
  meta,
  grip,
  actions,
  expanded = false,
  onExpandedChange,
  children,
  className,
}: WallTileProps) => {
  const t = useT(ComponentsMessages)
  const id = useId()
  return (
    <article
      aria-labelledby={id}
      data-state={state}
      className={cx(
        "@container relative flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border bg-surface shadow-xs",
        asksMe(state)
          ? "border-waiting-dot"
          : state === "failed"
            ? "border-danger-line"
            : "border-default",
        className,
      )}
    >
      {state === "working" ? <WorkingEdge /> : null}
      <header className="flex h-10 shrink-0 items-center gap-1.5 border-b border-subtle pr-1.5 pl-2">
        {grip}
        <StateMark state={state} iconOnly />
        <h2 id={id} className="min-w-0 truncate text-body font-medium text-primary">
          {href === undefined ? (
            title
          ) : (
            <a href={href} className={cx("rounded-sm hover:underline", focusRingInset)}>
              {title}
            </a>
          )}
        </h2>
        {place === undefined ? null : (
          <span className="hidden min-w-0 truncate text-small text-tertiary @[360px]:inline">
            {place}
          </span>
        )}
        <span className="ml-auto flex shrink-0 items-center gap-0.5">
          {present(meta) ? (
            <span className="mr-1 text-small text-tertiary tabular-nums">{meta}</span>
          ) : null}
          {actions}
          {onExpandedChange === undefined ? null : (
            <IconButton
              icon={expanded ? Minimize2 : Maximize2}
              size="xs"
              label={t(expanded ? "wallShrink" : "wallExpand", { name: title })}
              onClick={() => onExpandedChange(!expanded)}
            />
          )}
        </span>
      </header>
      <div className="min-h-0 flex-1">{children}</div>
    </article>
  )
}
