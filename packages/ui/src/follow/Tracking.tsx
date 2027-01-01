import { ArrowDown, ArrowUp, Columns3, List as ListIcon, ListOrdered, X } from "lucide-react"
import { type ReactNode, useRef } from "react"
import { Board } from "../data/Board.tsx"
import { List, Row } from "../data/List.tsx"
import { movedDown, movedTo, movedUp } from "../data/sortModel.ts"
import { cx, focusRing } from "../internal/cx.ts"
import { type Text, useT, useText } from "../internal/i18n.tsx"
import { present } from "../internal/present.ts"
import { besideKey, useFocusKept } from "../internal/useFocusKept.ts"
import { ComponentsMessages } from "../messages.ts"
import { toast } from "../overlay/toastStore.ts"
import { IconButton } from "../primitives/IconButton.tsx"
import { SegmentedControl } from "../primitives/SegmentedControl.tsx"
import { StatusBadge } from "../primitives/StatusBadge.tsx"
import { TONE_PILL } from "../primitives/tones.ts"
import type { LucideIcon, Tone } from "../types.ts"
import { type TrackedPlace, trackedMove, trackedOrder } from "./trackingModel.ts"

export type TrackingLook = "list" | "board" | "steps"

export interface TrackingState {
  readonly id: string
  readonly label: string
  readonly icon: LucideIcon
  readonly tone: Tone
}

export interface TrackedItem extends TrackedPlace {
  readonly title: string
  readonly href?: string | undefined
  /** Under its title: what it waits for, its pull request. */
  readonly note?: ReactNode
}

export interface TrackingProps {
  /** In the order the work is done. */
  readonly items: ReadonlyArray<TrackedItem>
  /** The states they go through, in order. */
  readonly states: ReadonlyArray<TrackingState>
  readonly look: TrackingLook
  readonly onLook?: ((look: TrackingLook) => void) | undefined
  /**
   * All of them, once one was moved; a text says why it was refused. Without it, they stay where
   * they are.
   */
  readonly onMove?: ((places: ReadonlyArray<TrackedPlace>) => Promise<Text | null>) | undefined
  readonly onRemove?: ((key: string) => void) | undefined
  readonly "aria-label": string
  readonly className?: string | undefined
}

const keyOf = ({ key }: TrackedItem) => key
const placesOf = (items: ReadonlyArray<TrackedItem>) =>
  items.map(({ key, state }): TrackedPlace => ({ key, state }))

/** Where a longer work is, as the form that suits it: a list, a board, or steps. */
export const Tracking = ({ look, onLook, onRemove, className, ...props }: TrackingProps) => {
  const t = useT(ComponentsMessages)
  const box = useRef<HTMLDivElement | null>(null)
  const keepFocus = useFocusKept(box)
  const remove =
    onRemove &&
    ((key: string) => {
      keepFocus(...besideKey(props.items.map(keyOf), key).map(removeOf), "all")
      onRemove(key)
    })
  const Look = LOOKS[look]
  return (
    <div
      ref={box}
      data-focus="all"
      tabIndex={-1}
      className={cx("flex min-w-0 flex-col gap-3 rounded-sm", focusRing, className)}
    >
      {onLook === undefined ? null : (
        <SegmentedControl
          size="sm"
          className="self-end"
          aria-label={t("trackingLook")}
          value={look}
          onChange={onLook}
          options={[
            { value: "list", label: t("trackingList"), icon: ListIcon, iconOnly: true },
            { value: "board", label: t("trackingBoard"), icon: Columns3, iconOnly: true },
            { value: "steps", label: t("trackingSteps"), icon: ListOrdered, iconOnly: true },
          ]}
        />
      )}
      <Look {...props} onRemove={remove} />
    </div>
  )
}

type LookProps = Omit<TrackingProps, "look" | "onLook" | "className">

const removeOf = (key: string) => `remove:${key}`

/** Sends a move from a form that shows nothing before it is done, and says why it was refused. */
const useMove = (onMove: TrackingProps["onMove"]) => {
  const t = useT(ComponentsMessages)
  const text = useText()
  return (
    onMove &&
    ((places: ReadonlyArray<TrackedPlace>) =>
      onMove(places).then(
        (why) => {
          if (why !== null) toast({ tone: "danger", title: text(why) })
        },
        () => {
          toast({ tone: "danger", title: t("failedGeneric") })
        },
      ))
  )
}

const stateOf = (states: ReadonlyArray<TrackingState>, id: string) =>
  states.find((state) => state.id === id)

const StateOf = ({
  states,
  id,
}: {
  readonly states: ReadonlyArray<TrackingState>
  readonly id: string
}) => {
  const state = stateOf(states, id)
  return state === undefined ? null : (
    <StatusBadge tone={state.tone} icon={state.icon} label={state.label} />
  )
}

const Remove = ({
  item,
  onRemove,
}: {
  readonly item: TrackedItem
  readonly onRemove: TrackingProps["onRemove"]
}) => {
  const t = useT(ComponentsMessages)
  return onRemove === undefined ? null : (
    <IconButton
      icon={X}
      size="xs"
      data-focus={removeOf(item.key)}
      label={t("removeValue", { value: item.title })}
      onClick={() => onRemove(item.key)}
    />
  )
}

const Title = ({ item: { title, href } }: { readonly item: TrackedItem }) =>
  href === undefined ? (
    <span className="min-w-0 break-words font-medium text-primary">{title}</span>
  ) : (
    <a
      href={href}
      className={cx(
        "min-w-0 rounded-sm break-words font-medium text-primary hover:underline",
        focusRing,
      )}
    >
      {title}
    </a>
  )

const AsList = ({ items, states, onMove, onRemove, ...aria }: LookProps) => {
  // The list shows a move at once: the next one starts from it, whether `items` has it yet or not.
  const sent = useRef<{ readonly from: typeof items; readonly to: typeof items } | null>(null)
  const move = async (keys: ReadonlyArray<string>, index: number) => {
    if (onMove === undefined) return null
    const shown = sent.current?.from === items ? sent.current.to : items
    const next = trackedOrder(shown, movedTo(shown.map(keyOf), keys, index))
    const mine = { from: items, to: next }
    sent.current = mine
    let why: Text | null | undefined
    try {
      why = await onMove(placesOf(next))
      return why
    } finally {
      // Refused, or failed: the list puts it back.
      if (why !== null && sent.current === mine) sent.current = null
    }
  }
  return (
    <List
      aria-label={aria["aria-label"]}
      items={items}
      getKey={keyOf}
      sortable={
        onMove === undefined
          ? undefined
          : { nameOf: ({ title }) => title, onMove: (keys, to) => move(keys, to.index) }
      }
      renderRow={(item, { sort }) => (
        <Row
          {...(item.href === undefined ? {} : { href: item.href })}
          leading={sort?.handle}
          title={item.title}
          titleHint={item.title}
          meta={item.note}
          trailing={<StateOf states={states} id={item.state} />}
          controls={onRemove === undefined ? undefined : <Remove item={item} onRemove={onRemove} />}
        />
      )}
    />
  )
}

/** No state has this id: theirs are names of the service. */
const OTHERS = " others"

const AsBoard = ({ items, states, onMove, onRemove, ...aria }: LookProps) => {
  const t = useT(ComponentsMessages)
  const move = useMove(onMove)
  const known = new Set(states.map(({ id }) => id))
  const others = items.filter(({ state }) => !known.has(state))
  return (
    <Board
      aria-label={aria["aria-label"]}
      columns={[
        ...states.map(({ id, label, tone }) => ({
          ...{ id, title: label, tone },
          items: items.filter(({ state }) => state === id),
        })),
        // A state I was not told of: it is still part of the work.
        ...(others.length === 0 ? [] : [{ id: OTHERS, title: t("trackingOther"), items: others }]),
      ]}
      getKey={keyOf}
      nameOf={({ title }) => title}
      onMove={
        move &&
        ((key, to) => {
          if (known.has(to.column)) void move(trackedMove(placesOf(items), key, to))
        })
      }
      renderCard={(item) => (
        <div className="flex items-start gap-1">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <Title item={item} />
            {present(item.note) ? (
              <div className="text-small text-secondary">{item.note}</div>
            ) : null}
          </div>
          <Remove item={item} onRemove={onRemove} />
        </div>
      )}
    />
  )
}

const AsSteps = ({ items, states, onMove, onRemove, ...aria }: LookProps) => {
  const t = useT(ComponentsMessages)
  const box = useRef<HTMLOListElement | null>(null)
  const keepFocus = useFocusKept(box)
  const send = useMove(onMove)
  const keys = items.map(keyOf)
  // A browser may take the focus off a button whose row moves, or that cannot be used any more.
  const move = (key: string, way: "up" | "down") => {
    keepFocus(`${way}:${key}`, `${way === "up" ? "down" : "up"}:${key}`)
    void send?.(trackedOrder(placesOf(items), (way === "up" ? movedUp : movedDown)(keys, [key])))
  }
  return (
    <ol ref={box} aria-label={aria["aria-label"]} className="flex flex-col">
      {items.map((item, index) => {
        const state = stateOf(states, item.state)
        const Icon = state?.icon
        return (
          <li key={item.key} className="group/step relative flex gap-3 pb-5 last:pb-0">
            {index === items.length - 1 ? null : (
              <span
                aria-hidden
                className="absolute top-8 bottom-1 left-3.5 w-px -translate-x-1/2 bg-default"
              />
            )}
            <span
              aria-hidden
              className={cx(
                "relative flex size-7 shrink-0 items-center justify-center rounded-full ring-1 ring-inset",
                TONE_PILL[state?.tone ?? "neutral"],
              )}
            >
              {Icon === undefined ? null : <Icon className="size-3.5" />}
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5 pt-1 text-body">
              <Title item={item} />
              <div className="flex flex-wrap gap-x-2 text-small text-secondary">
                {state === undefined ? null : <span>{state.label}</span>}
                {present(item.note) ? <span>{item.note}</span> : null}
              </div>
            </div>
            <div className="flex shrink-0 items-start gap-0.5">
              {onMove === undefined ? null : (
                <>
                  <IconButton
                    icon={ArrowUp}
                    size="xs"
                    disabled={index === 0}
                    label={t("moveUpNamed", { name: item.title })}
                    data-focus={`up:${item.key}`}
                    onClick={() => move(item.key, "up")}
                  />
                  <IconButton
                    icon={ArrowDown}
                    size="xs"
                    disabled={index === items.length - 1}
                    label={t("moveDownNamed", { name: item.title })}
                    data-focus={`down:${item.key}`}
                    onClick={() => move(item.key, "down")}
                  />
                </>
              )}
              <Remove item={item} onRemove={onRemove} />
            </div>
          </li>
        )
      })}
    </ol>
  )
}

const LOOKS = { list: AsList, board: AsBoard, steps: AsSteps } as const
