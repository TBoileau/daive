import {
  closestCorners,
  DndContext,
  DragOverlay,
  type Over,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core"
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable"
import { GripVertical } from "lucide-react"
import {
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react"
import { createPortal } from "react-dom"
import { cx, focusRing } from "../internal/cx.ts"
import { useT } from "../internal/i18n.tsx"
import { SILENT, sortableStyle } from "../internal/sortable.ts"
import { useReducedMotion } from "../internal/useReducedMotion.ts"
import { ComponentsMessages } from "../messages.ts"
import { Pill } from "../primitives/Badge.tsx"
import { TONE_DOT_BG } from "../primitives/tones.ts"
import type { Tone } from "../types.ts"
import { arrowPlace, type BoardOrder, type BoardPlace, moveCard, placeOf } from "./boardModel.ts"

export interface BoardColumn<T> {
  readonly id: string
  readonly title: string
  readonly tone?: Tone | undefined
  readonly items: ReadonlyArray<T>
  /** On the right of the title: an "Add" button. */
  readonly action?: ReactNode
}

export interface BoardProps<T> {
  readonly columns: ReadonlyArray<BoardColumn<T>>
  readonly getKey: (item: T) => string
  /** The card's name, in the announcements and its grip. */
  readonly nameOf: (item: T) => string
  /** What a card shows; the board draws its frame and its grip. */
  readonly renderCard: (item: T) => ReactNode
  /**
   * A card was dropped elsewhere: give the new `columns`, or the same ones to refuse the move.
   * Without it, the cards stay where they are.
   */
  readonly onMove?: ((id: string, to: BoardPlace) => void) | undefined
  readonly "aria-label": string
  readonly className?: string | undefined
}

const CARD = "group/card relative rounded-xl border border-default bg-raised p-3 text-body"
/** Room for the grip, on its corner. */
const MOVABLE = "pr-8"

const Card = ({
  id,
  name,
  movable,
  lifted,
  reduced,
  helpId,
  onKeyDown,
  onPress,
  onBlur,
  children,
}: {
  readonly id: string
  readonly name: string
  readonly movable: boolean
  /** Lifted by the keys: drawn raised, where the arrows put it. */
  readonly lifted: boolean
  readonly reduced: boolean
  readonly helpId: string
  readonly onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void
  readonly onPress: () => void
  readonly onBlur: () => void
  readonly children: ReactNode
}) => {
  const t = useT(ComponentsMessages)
  const sortable = useSortable({ id, disabled: !movable, ...(reduced ? { transition: null } : {}) })
  return (
    <li
      ref={sortable.setNodeRef}
      data-card={id}
      data-lifted={lifted ? "" : undefined}
      onPointerDown={sortable.listeners?.onPointerDown as never}
      style={sortableStyle(sortable)}
      className={cx(
        CARD,
        "shadow-xs",
        movable && cx(MOVABLE, "cursor-grab touch-manipulation hover:border-strong"),
        sortable.isDragging && "opacity-40",
        lifted && "border-accent! shadow-md ring-4 ring-focus/20",
      )}
    >
      {children}
      {movable ? (
        <button
          type="button"
          data-grip={id}
          aria-label={t("boardHandle", { name })}
          aria-describedby={helpId}
          aria-pressed={lifted}
          onKeyDown={onKeyDown}
          onKeyUp={(event) => {
            // Firefox clicks on the way up of the space bar, which has already been heard.
            if (event.key === " ") event.preventDefault()
          }}
          onClick={(event) => {
            // No pointer behind it: a screen reader or a voice command.
            if (event.detail === 0) onPress()
          }}
          onBlur={onBlur}
          className={cx(
            "absolute top-2 right-1.5 flex size-6 cursor-grab touch-none items-center justify-center rounded-md text-tertiary opacity-0 transition-opacity duration-fast",
            "group-hover/card:opacity-100 focus-visible:opacity-100 pointer-coarse:size-8 pointer-coarse:opacity-100",
            focusRing,
          )}
        >
          <GripVertical aria-hidden className="size-4" />
        </button>
      ) : null}
    </li>
  )
}

const Column = ({
  id,
  title,
  tone,
  action,
  ids,
  target,
  children,
}: {
  readonly id: string
  readonly title: string
  readonly tone: Tone
  readonly action: ReactNode
  readonly ids: ReadonlyArray<string>
  /** The card in the air would land here. */
  readonly target: boolean
  readonly children: ReactNode
}) => {
  const t = useT(ComponentsMessages)
  const titleId = useId()
  const { setNodeRef } = useDroppable({ id })
  return (
    <section
      aria-labelledby={titleId}
      className={cx(
        "flex min-w-60 max-w-96 flex-1 flex-col gap-2 rounded-2xl bg-sunken/60 p-2 ring-1 ring-default/70 transition-[background-color,box-shadow] duration-base ring-inset",
        target && "bg-selected ring-accent/50",
      )}
    >
      <div className="flex h-8 items-center gap-2 px-2">
        <span aria-hidden className={cx("size-2 shrink-0 rounded-full", TONE_DOT_BG[tone])} />
        <h2 id={titleId} className="min-w-0 truncate text-heading text-primary">
          {title}
        </h2>
        <Pill>{ids.length}</Pill>
        <span className="ml-auto flex shrink-0">{action}</span>
      </div>
      <SortableContext items={[...ids]} strategy={verticalListSortingStrategy}>
        <ul ref={setNodeRef} className="flex min-h-16 flex-1 flex-col gap-2">
          {children}
        </ul>
      </SortableContext>
      {ids.length === 0 ? (
        <p className="pointer-events-none -mt-16 flex h-14 items-center justify-center text-small text-tertiary">
          {t("boardEmpty")}
        </p>
      ) : null}
    </section>
  )
}

/**
 * Cards in columns, moved by the pointer or by the keys: on a card's grip, Space lifts it, the
 * arrows move it, Space drops it, Escape puts it back, and each place is said. The board only asks:
 * what `columns` says next is what shows.
 */
export const Board = <T,>({
  columns,
  getKey,
  nameOf,
  renderCard,
  onMove,
  className,
  ...aria
}: BoardProps<T>) => {
  const t = useT(ComponentsMessages)
  const reduced = useReducedMotion()
  const helpId = useId()
  const box = useRef<HTMLDivElement | null>(null)
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }))
  const [lift, setLift] = useState<{
    readonly id: string
    readonly via: "keys" | "pointer"
    readonly order: BoardOrder
  } | null>(null)
  const [said, setSaid] = useState("")
  const refocus = useRef<string | null>(null)

  const given: BoardOrder = Object.fromEntries(
    columns.map((column) => [column.id, column.items.map(getKey)]),
  )
  const order = lift?.order ?? given
  const byKey = new Map(
    columns.flatMap((column) => column.items).map((item) => [getKey(item), item]),
  )
  const name = (id: string) => {
    const item = byKey.get(id)
    return item === undefined ? id : nameOf(item)
  }
  const titleOf = (id: string) => columns.find((column) => column.id === id)?.title ?? id

  // A card that changes column is another node: its grip takes the focus back.
  useLayoutEffect(() => {
    const id = refocus.current
    if (id === null) return
    refocus.current = null
    box.current?.querySelector<HTMLElement>(`[data-grip="${CSS.escape(id)}"]`)?.focus()
  })
  // The lifted card is gone (someone else removed it): the gesture ends with it.
  const gone = lift !== null && !byKey.has(lift.id)
  useEffect(() => {
    if (gone) setLift(null)
  }, [gone])

  const drop = (id: string, next: BoardOrder) => {
    const to = placeOf(next, id)
    const from = placeOf(given, id)
    setLift(null)
    if (to === null || from === null) return
    setSaid(t("boardDropped", { name: name(id), column: titleOf(to.column) }))
    if (to.column !== from.column || to.index !== from.index) onMove?.(id, to)
  }
  const cancel = (id: string) => {
    setLift(null)
    setSaid(t("boardCancelled", { name: name(id) }))
  }

  /** Lifts a card, or puts down the one it is. */
  const toggle = (id: string) => {
    const held = lift?.via === "keys" && lift.id === id ? lift : null
    refocus.current = id
    if (held === null) {
      setLift({ id, via: "keys", order: given })
      setSaid(t("boardLifted", { name: name(id) }))
    } else drop(id, held.order)
  }
  const onKeyDown = (id: string) => (event: KeyboardEvent<HTMLButtonElement>) => {
    const held = lift?.via === "keys" && lift.id === id ? lift : null
    if (event.key === " " || event.key === "Enter") {
      event.preventDefault()
      toggle(id)
      return
    }
    if (held === null) return
    if (event.key === "Escape") {
      event.preventDefault()
      event.stopPropagation()
      refocus.current = id
      cancel(id)
      return
    }
    if (!event.key.startsWith("Arrow")) return
    event.preventDefault()
    const to = arrowPlace(
      held.order,
      columns.map((column) => column.id),
      id,
      event.key,
    )
    if (to === null) return
    const next = moveCard(held.order, id, to)
    const place = placeOf(next, id) ?? to
    refocus.current = id
    setLift({ ...held, order: next })
    setSaid(
      t("boardAt", {
        column: titleOf(place.column),
        position: place.index + 1,
        total: next[place.column]?.length ?? 1,
      }),
    )
  }

  /** The place under the pointer: over a card, its own; over a column, its end. */
  const placeUnder = (over: Over | null, current: BoardOrder): BoardPlace | null => {
    if (over === null) return null
    const id = String(over.id)
    const column = current[id]
    return column === undefined ? placeOf(current, id) : { column: id, index: column.length }
  }

  const inAir = lift?.via === "pointer" ? byKey.get(lift.id) : undefined
  const over = lift === null ? null : placeOf(lift.order, lift.id)
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      // The board says it in its own words.
      accessibility={{
        announcements: SILENT,
        screenReaderInstructions: { draggable: "" },
      }}
      onDragStart={({ active }) => setLift({ id: String(active.id), via: "pointer", order: given })}
      onDragOver={({ active, over: under }) => {
        const id = String(active.id)
        setLift((held) => {
          if (held === null) return held
          const from = placeOf(held.order, id)
          const to = placeUnder(under, held.order)
          // Inside a column dnd-kit moves the cards itself, until the drop.
          if (from === null || to === null || from.column === to.column) return held
          return { ...held, order: moveCard(held.order, id, to) }
        })
      }}
      onDragEnd={({ active, over: under }) => {
        if (lift === null) return
        const id = String(active.id)
        const to = under === null || String(under.id) === id ? null : placeUnder(under, lift.order)
        drop(id, to === null ? lift.order : moveCard(lift.order, id, to))
      }}
      onDragCancel={({ active }) => cancel(String(active.id))}
    >
      {/* biome-ignore lint/a11y/useSemanticElements: a group of columns, not a form's fieldset. */}
      <div
        ref={box}
        role="group"
        aria-label={aria["aria-label"]}
        className={cx("flex items-stretch -m-1 gap-3 overflow-x-auto p-1", className)}
      >
        <span id={helpId} hidden>
          {t("boardHelp")}
        </span>
        {columns.map((column) => {
          const ids = order[column.id] ?? []
          return (
            <Column
              key={column.id}
              id={column.id}
              title={column.title}
              tone={column.tone ?? "neutral"}
              action={column.action}
              ids={ids}
              target={over?.column === column.id}
            >
              {ids.map((id) => {
                const item = byKey.get(id)
                return item === undefined ? null : (
                  <Card
                    key={id}
                    id={id}
                    name={nameOf(item)}
                    movable={onMove !== undefined}
                    lifted={lift?.via === "keys" && lift.id === id}
                    reduced={reduced}
                    helpId={helpId}
                    onKeyDown={onKeyDown(id)}
                    onPress={() => toggle(id)}
                    onBlur={() => {
                      // Left while lifted (a click elsewhere), not moved to another column.
                      if (lift?.via === "keys" && lift.id === id && refocus.current === null)
                        cancel(id)
                    }}
                  >
                    {renderCard(item)}
                  </Card>
                )
              })}
            </Column>
          )
        })}
        <span role="status" className="sr-only">
          {said}
        </span>
      </div>
      {/* In the body: what has a filter would hold it, and draw it beside the pointer. */}
      {createPortal(
        <DragOverlay dropAnimation={reduced ? null : { duration: 180, easing: "ease-out" }}>
          {inAir === undefined ? null : (
            <div className={cx(CARD, MOVABLE, "rotate-2 cursor-grabbing shadow-lg")}>
              {renderCard(inAir)}
            </div>
          )}
        </DragOverlay>,
        document.body,
      )}
    </DndContext>
  )
}
