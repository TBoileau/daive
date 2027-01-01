import { FileDiff, Folder } from "lucide-react"
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react"
import { type TreeNode, TreeView } from "../data/TreeView.tsx"
import { cx } from "../internal/cx.ts"
import { Diff } from "./Diff.tsx"
import type { DiffHunk } from "./diffHunks.ts"
import { type FileBranch, filesIn, fileTree, foldersIn } from "./fileTree.ts"

export interface FileChange {
  /** Unique, with `/` between its folders. */
  readonly path: string
  readonly additions: number
  readonly deletions: number
  readonly hunks: ReadonlyArray<DiffHunk>
  /** Why its lines are not all there. */
  readonly truncated?: ReactNode
}

export interface ChangesProps {
  readonly files: ReadonlyArray<FileChange>
  /** Names the tree. */
  readonly "aria-label": string
  readonly className?: string | undefined
}

const nodesOf = (tree: ReadonlyArray<FileBranch<FileChange>>): ReadonlyArray<TreeNode> =>
  tree.map((branch) =>
    branch.type === "folder"
      ? { id: branch.path, label: branch.name, icon: Folder, children: nodesOf(branch.children) }
      : {
          id: branch.path,
          label: branch.name,
          icon: FileDiff,
          meta: (
            <span className="font-mono text-mono-sm tabular-nums">
              <span className="text-success">+{branch.file.additions}</span>{" "}
              <span className="text-danger">−{branch.file.deletions}</span>
            </span>
          ),
        },
  )

/** What is under the header that sticks at the top of a page. */
const UNDER_HEADER = "calc(var(--page-header-height, 0px) + 1rem)"

/**
 * What changes in several files: their tree on the left, which stays in sight and follows what is
 * read; their diffs on the right, one under the other. Under 800 px the tree is above.
 */
export const Changes = ({ files, className, ...aria }: ChangesProps) => {
  const tree = useMemo(() => fileTree(files), [files])
  const ordered = useMemo(() => filesIn(tree), [tree])
  const diffs = useRef<HTMLDivElement | null>(null)
  /** Chosen in the tree: it stays so while on screen, even when it cannot reach the top. */
  const chosen = useRef<Element | null>(null)
  const [read, setRead] = useState<string | null>(null)
  const current = ordered.some(({ path }) => path === read) ? read : (ordered[0]?.path ?? null)

  const boxes = () => [...(diffs.current?.children ?? [])]
  const pathOf = (box: Element | undefined) => box?.getAttribute("data-path") ?? null
  const choose = ({ id, children }: TreeNode) => {
    if (children !== undefined) return
    const box = boxes().find((one) => pathOf(one) === id)
    chosen.current = box ?? null
    setRead(id)
    box?.scrollIntoView({ block: "start" })
  }

  useEffect(() => {
    const onScroll = (event: Event) => {
      const box = diffs.current
      // A diff scrolls sideways too: only what holds them all moves them.
      if (box === null || !(event.target instanceof Node) || !event.target.contains(box)) return
      const isSeen = (one: Element) => {
        const { top, bottom } = one.getBoundingClientRect()
        return bottom > edgeOf(one) && top < window.innerHeight
      }
      if (chosen.current !== null && isSeen(chosen.current)) return
      chosen.current = null
      const first = [...box.children].find(isSeen)
      if (first !== undefined) setRead(first.getAttribute("data-path"))
    }
    // Scrolling does not bubble: the page's own box is somewhere above.
    document.addEventListener("scroll", onScroll, { capture: true, passive: true })
    return () => document.removeEventListener("scroll", onScroll, { capture: true })
  }, [])

  const shown = useMemo(
    () =>
      ordered.map(({ path, hunks, truncated }) => (
        <div key={path} data-path={path} style={{ scrollMarginTop: UNDER_HEADER }}>
          <Diff path={path} hunks={hunks} truncated={truncated} />
        </div>
      )),
    [ordered],
  )
  return (
    <div className={cx("@container min-w-0", className)}>
      <div className="flex flex-col gap-6 @[800px]:flex-row @[800px]:items-start">
        <div
          className={cx(
            "-mx-1 max-h-60 shrink-0 overflow-y-auto overscroll-contain px-1 py-0.5",
            "@[800px]:sticky @[800px]:w-72",
            "@[800px]:max-h-[calc(var(--page-frame-height,100dvh)-var(--page-header-height,0px)-2rem)]",
          )}
          style={{ top: UNDER_HEADER }}
        >
          <TreeView
            // Other files: all their folders are open again.
            key={foldersIn(tree).join("\n")}
            aria-label={aria["aria-label"]}
            nodes={nodesOf(tree)}
            defaultExpanded={foldersIn(tree)}
            selected={current}
            onSelect={choose}
          />
        </div>
        <div ref={diffs} className="flex min-w-0 flex-1 flex-col gap-4">
          {shown}
        </div>
      </div>
    </div>
  )
}

/** Where a box starts to be read: under the header, as its own margin says. */
const edgeOf = (box: Element) => Number.parseFloat(getComputedStyle(box).scrollMarginTop) || 0
