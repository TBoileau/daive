import { ArrowDown, ArrowUp, GripVertical, MoveDiagonal2, X } from "lucide-react"
import {
  type KeyboardEvent,
  memo,
  type PointerEvent,
  type ReactNode,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react"
import { cx, focusRing } from "../internal/cx.ts"
import { useT } from "../internal/i18n.tsx"
import { useWidth } from "../internal/useWidth.ts"
import { ComponentsMessages } from "../messages.ts"
import { IconButton } from "../primitives/IconButton.tsx"
import {
  GRID_COLUMNS,
  GRID_GAP,
  GRID_NARROW,
  GRID_ROW,
  type GridLeast,
  type GridPlace,
  inReadingOrder,
  moved,
  resized,
  sameGrid,
  settled,
  stepped,
  swapped,
} from "./gridModel.ts"

export interface TemplateGridProps {
  /** Where each one is. What does not fit is made to. */
  readonly places: ReadonlyArray<GridPlace>
  readonly nameOf: (id: string) => string
  /** The smallest each can be and still be read. */
  readonly leastOf?: ((id: string) => GridLeast) | undefined
  /** Usually a `TemplateFrame`. It is given its whole cell. */
  readonly renderItem: (id: string) => ReactNode
  /** They are moved, resized and removed. What they hold cannot be used meanwhile. */
  readonly editing?: boolean | undefined
  /** All of them, once one was moved or resized. */
  readonly onChange?: ((places: ReadonlyArray<GridPlace>) => void) | undefined
  readonly onRemove?: ((id: string) => void) | undefined
  readonly "aria-label": string
  readonly className?: string | undefined
}

/** What is done with the pointer, from where it started. */
interface Drag {
  readonly id: string
  readonly type: "move" | "resize"
  readonly pointer: number
  readonly from: { readonly x: number; readonly y: number }
  readonly start: GridPlace
  /** How far it went, in cells: the grid is made from it, for it may change meanwhile. */
  readonly by: { readonly x: number; readonly y: number }
}

const ARROWS = {
  ArrowLeft: "left",
  ArrowRight: "right",
  ArrowUp: "up",
  ArrowDown: "down",
} as const

const isNarrow = (width: number) => (width < GRID_NARROW ? 1 : 0)
const px = (cells: number) => cells * GRID_ROW + (cells - 1) * GRID_GAP

const dragged = (
  places: ReadonlyArray<GridPlace>,
  { id, type, start, by }: Drag,
  leastOf: TemplateGridProps["leastOf"],
) =>
  type === "move"
    ? moved(places, id, { x: start.x + by.x, y: start.y + by.y })
    : resized(places, id, { w: start.w + by.x, h: start.h + by.y }, leastOf?.(id))

/** All the places are drawn at each step of a move: what they hold is not. */
const Held = memo(
  ({ id, render }: { readonly id: string; readonly render: TemplateGridProps["renderItem"] }) =>
    render(id),
)

/**
 * Templates on a grid of twelve columns. While it is edited, each has a grip to move it and a
 * corner to resize it, with the pointer or the arrows, and the others make room. In a narrow
 * place they are one under the other, and two buttons change their order.
 */
export const TemplateGrid = ({
  places: given,
  nameOf,
  leastOf,
  renderItem,
  editing = false,
  onChange,
  onRemove,
  className,
  ...aria
}: TemplateGridProps) => {
  const t = useT(ComponentsMessages)
  const helpId = useId()
  const box = useRef<HTMLUListElement | null>(null)
  const narrow = useWidth(box, isNarrow) === 1
  const [drag, setDrag] = useState<Drag | null>(null)
  const [said, setSaid] = useState("")
  const refocus = useRef<string | null>(null)
  const removed = useRef<{ readonly id: string; readonly next: string | undefined } | null>(null)
  const settledPlaces = settled(given, leastOf)
  // What is dragged may be removed, and the page left: nothing is held then.
  const held = editing && !narrow && settledPlaces.some(({ id }) => id === drag?.id) ? drag : null
  if (held !== drag) setDrag(null)
  const places = held === null ? settledPlaces : dragged(settledPlaces, held, leastOf)
  // The same order whatever moves: what is in them stays as it is.
  const ids = inReadingOrder(settledPlaces).map(({ id }) => id)

  const focusOn = (key: string) =>
    box.current?.querySelector<HTMLElement>(`[data-part="${CSS.escape(key)}"]`)?.focus()
  useLayoutEffect(() => {
    // One that moved is the same node elsewhere: a browser may take the focus off it.
    if (refocus.current !== null) focusOn(refocus.current)
    refocus.current = null
    const gone = removed.current
    if (gone === null || ids.includes(gone.id)) return
    removed.current = null
    // Its button went with it: the focus goes to the next one, unless I put it elsewhere.
    if (document.activeElement === document.body && gone.next !== undefined) {
      focusOn(`move:${gone.next}`)
      focusOn(`up:${gone.next}`)
    }
  })

  const commit = (
    next: ReadonlyArray<GridPlace>,
    id: string,
    type: Drag["type"],
    part: string = type,
  ) => {
    const place = next.find((one) => one.id === id)
    if (place === undefined || sameGrid(next, settledPlaces)) return
    refocus.current = `${part}:${id}`
    const name = nameOf(id)
    setSaid(
      type === "resize"
        ? t("gridResized", { name, columns: place.w, rows: place.h })
        : t("gridMoved", { name, column: place.x + 1, row: place.y + 1 }),
    )
    onChange?.(next)
  }

  const start = (event: PointerEvent<HTMLElement>, place: GridPlace, type: Drag["type"]) => {
    if (event.button !== 0 || narrow) return
    event.currentTarget.setPointerCapture(event.pointerId)
    // Safari does not focus a button that is pressed: Escape would go elsewhere.
    event.currentTarget.focus()
    setDrag({
      ...{ id: place.id, type, pointer: event.pointerId, start: place },
      ...{ from: { x: event.clientX, y: event.clientY }, by: { x: 0, y: 0 } },
    })
  }
  const follow = (event: PointerEvent<HTMLElement>) => {
    const width = box.current?.clientWidth
    if (held === null || width === undefined || event.pointerId !== held.pointer) return
    const by = {
      x: Math.round((event.clientX - held.from.x) / ((width + GRID_GAP) / GRID_COLUMNS)),
      y: Math.round((event.clientY - held.from.y) / (GRID_ROW + GRID_GAP)),
    }
    if (by.x !== held.by.x || by.y !== held.by.y) setDrag({ ...held, by })
  }
  const drop = (event: PointerEvent<HTMLElement>) => {
    if (held === null || event.pointerId !== held.pointer) return
    commit(places, held.id, held.type)
    setDrag(null)
  }
  const swap = (id: string, by: -1 | 1) =>
    commit(swapped(settledPlaces, id, by), id, "move", by < 0 ? "up" : "down")
  const remove = (id: string) => {
    const at = ids.indexOf(id)
    removed.current = { id, next: ids[at + 1] ?? ids[at - 1] }
    setSaid(t("gridRemoved", { name: nameOf(id) }))
    onRemove?.(id)
  }
  const onKeyDown = (event: KeyboardEvent<HTMLElement>, place: GridPlace, type: Drag["type"]) => {
    if (event.key === "Escape" && held !== null) return setDrag(null)
    const arrow = Object.hasOwn(ARROWS, event.key) ? ARROWS[event.key as keyof typeof ARROWS] : null
    if (arrow === null) return
    event.preventDefault()
    const { id, w, h } = place
    if (type === "move") return commit(stepped(settledPlaces, id, arrow), id, type)
    const [x, y] = ({ left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] } as const)[arrow]
    commit(resized(settledPlaces, id, { w: w + x, h: h + y }, leastOf?.(id)), id, type)
  }
  const handlers = (place: GridPlace, type: Drag["type"]) => ({
    "data-part": `${type}:${place.id}`,
    "aria-describedby": helpId,
    onPointerDown: (event: PointerEvent<HTMLElement>) => start(event, place, type),
    onPointerMove: follow,
    onPointerUp: drop,
    onPointerCancel: () => setDrag(null),
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => onKeyDown(event, place, type),
  })

  return (
    <>
      <span id={helpId} hidden>
        {t("gridHelp")}
      </span>
      <ul
        ref={box}
        aria-label={aria["aria-label"]}
        className={cx("relative grid min-w-0", className)}
        style={{
          gap: GRID_GAP,
          gridTemplateColumns: narrow
            ? "minmax(0, 1fr)"
            : `repeat(${GRID_COLUMNS}, minmax(0, 1fr))`,
          gridAutoRows: narrow ? "auto" : GRID_ROW,
        }}
      >
        {ids.map((id) => {
          const place = places.find((one) => one.id === id)
          if (place === undefined) return null
          const name = nameOf(id)
          return (
            <li
              key={id}
              className={cx("relative min-h-0 min-w-0", held?.id === id && "z-10 opacity-80")}
              style={
                narrow
                  ? { height: px(place.h) }
                  : {
                      gridColumn: `${place.x + 1} / span ${place.w}`,
                      gridRow: `${place.y + 1} / span ${place.h}`,
                    }
              }
            >
              <div
                className={cx("h-full", editing && "rounded-xl outline-2 outline-working-line/60")}
                inert={editing}
              >
                <Held id={id} render={renderItem} />
              </div>
              {editing ? (
                <>
                  <div className="absolute top-2 right-2 flex items-center gap-1 rounded-lg border border-default bg-raised p-0.5 shadow-sm">
                    {narrow ? (
                      <>
                        <IconButton
                          icon={ArrowUp}
                          size="sm"
                          data-part={`up:${id}`}
                          label={t("moveUpNamed", { name })}
                          onClick={() => swap(id, -1)}
                        />
                        <IconButton
                          icon={ArrowDown}
                          size="sm"
                          data-part={`down:${id}`}
                          label={t("moveDownNamed", { name })}
                          onClick={() => swap(id, 1)}
                        />
                      </>
                    ) : (
                      <button
                        type="button"
                        aria-label={t("boardHandle", { name })}
                        className={cx(
                          "flex size-7 cursor-grab touch-none items-center justify-center rounded-md text-secondary hover:bg-hover hover:text-primary",
                          focusRing,
                        )}
                        {...handlers(place, "move")}
                      >
                        <GripVertical aria-hidden className="size-4" />
                      </button>
                    )}
                    {onRemove === undefined ? null : (
                      <IconButton
                        icon={X}
                        size="sm"
                        label={t("gridRemove", { name })}
                        onClick={() => remove(id)}
                      />
                    )}
                  </div>
                  {narrow ? null : (
                    <button
                      type="button"
                      aria-label={t("gridResize", { name })}
                      className={cx(
                        "absolute right-1 bottom-1 flex size-7 cursor-nwse-resize touch-none items-center justify-center rounded-md border border-default bg-raised text-secondary shadow-sm hover:text-primary",
                        focusRing,
                      )}
                      {...handlers(place, "resize")}
                    >
                      <MoveDiagonal2 aria-hidden className="size-4" />
                    </button>
                  )}
                </>
              ) : null}
            </li>
          )
        })}
      </ul>
      <span role="status" className="sr-only">
        {said}
      </span>
    </>
  )
}
