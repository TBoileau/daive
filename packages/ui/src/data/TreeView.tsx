import { ChevronRight } from "lucide-react"
import { type KeyboardEvent, type ReactNode, useRef, useState } from "react"
import { cx, focusRingInset } from "../internal/cx.ts"
import { useControllable } from "../internal/useControllable.ts"
import type { LucideIcon } from "../types.ts"

export interface TreeNode {
  /** Unique in the whole tree. */
  readonly id: string
  /** Plain text: also what typing jumps to. */
  readonly label: string
  readonly icon?: LucideIcon | undefined
  /** On the right: a badge, a count. */
  readonly meta?: ReactNode
  /** An empty list is a folder with nothing in it. */
  readonly children?: ReadonlyArray<TreeNode> | undefined
}

export interface TreeViewProps {
  readonly nodes: ReadonlyArray<TreeNode>
  readonly "aria-label": string
  readonly selected?: string | null | undefined
  readonly onSelect?: ((node: TreeNode) => void) | undefined
  /** The open branches, by id; its own state without it. */
  readonly expanded?: ReadonlySet<string> | undefined
  readonly defaultExpanded?: Iterable<string> | undefined
  readonly onExpandedChange?: ((expanded: ReadonlySet<string>) => void) | undefined
  readonly className?: string | undefined
}

interface Line {
  readonly node: TreeNode
  readonly level: number
  readonly parent: string | null
  readonly position: number
  readonly size: number
}

/** The lines on screen, top to bottom: the children of open branches only. */
export const treeLines = (
  nodes: ReadonlyArray<TreeNode>,
  expanded: ReadonlySet<string>,
  level = 1,
  parent: string | null = null,
): ReadonlyArray<Line> =>
  nodes.flatMap((node, index) => [
    { node, level, parent, position: index + 1, size: nodes.length },
    ...(node.children !== undefined && expanded.has(node.id)
      ? treeLines(node.children, expanded, level + 1, node.id)
      : []),
  ])

/**
 * Things inside things: files, a page's outline. One tab stop, then the keys of a tree: up and
 * down, right opens and goes in, left closes and goes out, Enter or Space chooses, a letter jumps.
 */
export const TreeView = ({
  nodes,
  selected,
  onSelect,
  expanded,
  defaultExpanded,
  onExpandedChange,
  className,
  ...aria
}: TreeViewProps) => {
  const box = useRef<HTMLDivElement | null>(null)
  const [initial] = useState<ReadonlySet<string>>(() => new Set(defaultExpanded ?? []))
  const [open, setOpen] = useControllable(expanded, initial, onExpandedChange)
  const [focused, setFocused] = useState<string | null>(null)
  const lines = treeLines(nodes, open)
  const shown = (id: string | null | undefined) => lines.some((line) => line.node.id === id)
  const stop = shown(focused) ? focused : shown(selected) ? selected : lines[0]?.node.id

  const toggle = (id: string, to: boolean) => {
    const next = new Set(open)
    if (to) next.add(id)
    else next.delete(id)
    setOpen(next)
  }
  const go = (id: string | null | undefined) => {
    if (id === null || id === undefined) return
    setFocused(id)
    box.current?.querySelector<HTMLElement>(`[data-node="${CSS.escape(id)}"]`)?.focus()
  }
  const choose = (node: TreeNode) => {
    if (node.children !== undefined) toggle(node.id, !open.has(node.id))
    onSelect?.(node)
  }
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return
    const at = lines.findIndex((line) => line.node.id === stop)
    const line = lines[at]
    if (line === undefined) return
    const { node } = line
    const branch = node.children !== undefined
    const isOpen = open.has(node.id)
    if (event.key === "ArrowDown") go(lines[at + 1]?.node.id)
    else if (event.key === "ArrowUp") go(lines[at - 1]?.node.id)
    else if (event.key === "Home") go(lines[0]?.node.id)
    else if (event.key === "End") go(lines.at(-1)?.node.id)
    else if (event.key === "ArrowRight") {
      if (branch && !isOpen) toggle(node.id, true)
      else if (branch) go(node.children?.[0]?.id)
    } else if (event.key === "ArrowLeft") {
      if (branch && isOpen) toggle(node.id, false)
      else go(line.parent)
    } else if (event.key === "Enter" || event.key === " ") choose(node)
    else if (event.key.length === 1) {
      const letter = event.key.toLowerCase()
      const after = [...lines.slice(at + 1), ...lines.slice(0, at)]
      go(after.find((one) => one.node.label.toLowerCase().startsWith(letter))?.node.id)
    } else return
    event.preventDefault()
  }
  return (
    <div
      ref={box}
      role="tree"
      aria-label={aria["aria-label"]}
      onKeyDown={onKeyDown}
      className={cx("flex min-w-0 flex-col gap-px", className)}
    >
      {lines.map(({ node, level, position, size }) => {
        const branch = node.children !== undefined
        const isOpen = branch && open.has(node.id)
        const isSelected = node.id === selected
        const Icon = node.icon
        return (
          // biome-ignore lint/a11y/useKeyWithClickEvents: the tree holds the keys of all its items.
          <div
            key={node.id}
            role="treeitem"
            data-node={node.id}
            aria-level={level}
            aria-posinset={position}
            aria-setsize={size}
            aria-expanded={branch ? isOpen : undefined}
            aria-selected={isSelected}
            tabIndex={node.id === stop ? 0 : -1}
            onFocus={() => setFocused(node.id)}
            onClick={() => choose(node)}
            className={cx(
              "flex h-7 cursor-default items-center gap-1.5 rounded-md pr-2 text-body select-none",
              "transition-colors duration-fast",
              isSelected
                ? "bg-selected font-medium text-accent"
                : "text-secondary hover:bg-hover hover:text-primary",
              focusRingInset,
            )}
            style={{ paddingLeft: 6 + (level - 1) * 16 }}
          >
            <ChevronRight
              aria-hidden
              className={cx(
                "size-3.5 shrink-0 text-tertiary transition-transform duration-base ease-out",
                isOpen && "rotate-90",
                !branch && "invisible",
              )}
            />
            {Icon ? <Icon aria-hidden className="size-4 shrink-0" /> : null}
            <span className="min-w-0 flex-1 truncate">{node.label}</span>
            {node.meta === undefined ? null : (
              <span className="shrink-0 text-small text-tertiary">{node.meta}</span>
            )}
          </div>
        )
      })}
    </div>
  )
}
