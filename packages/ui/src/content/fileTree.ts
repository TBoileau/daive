/** A folder of a tree of files: `name` holds several when each has only the next ("src/auth"). */
export interface FileFolder<F> {
  readonly type: "folder"
  readonly path: string
  readonly name: string
  readonly children: ReadonlyArray<FileBranch<F>>
}
export interface FileLeaf<F> {
  readonly type: "file"
  readonly path: string
  readonly name: string
  readonly file: F
}
export type FileBranch<F> = FileFolder<F> | FileLeaf<F>

const byName = (a: { readonly name: string }, b: { readonly name: string }) =>
  a.name.localeCompare(b.name, "en", { numeric: true })

/** Files in their folders: folders first, then files, each by name. */
export const fileTree = <F extends { readonly path: string }>(
  files: ReadonlyArray<F>,
  under = "",
): ReadonlyArray<FileBranch<F>> => {
  const leaves: Array<FileLeaf<F>> = []
  const inside = new Map<string, Array<F>>()
  for (const file of files) {
    const rest = file.path.slice(under.length)
    const cut = rest.indexOf("/")
    if (cut === -1) {
      leaves.push({ type: "file", path: file.path, name: rest, file })
      continue
    }
    const name = rest.slice(0, cut)
    inside.set(name, [...(inside.get(name) ?? []), file])
  }
  const folders = [...inside].map(([name, held]): FileFolder<F> => {
    const path = `${under}${name}`
    const children = fileTree(held, `${path}/`)
    const [only] = children
    return children.length === 1 && only?.type === "folder"
      ? { ...only, name: `${name}/${only.name}` }
      : { type: "folder", path, name, children }
  })
  return [...folders.sort(byName), ...leaves.sort(byName)]
}

/** The files of a tree, top to bottom. */
export const filesIn = <F>(tree: ReadonlyArray<FileBranch<F>>): ReadonlyArray<F> =>
  tree.flatMap((branch) => (branch.type === "file" ? [branch.file] : filesIn(branch.children)))

/** The paths of all its folders. */
export const foldersIn = <F>(tree: ReadonlyArray<FileBranch<F>>): ReadonlyArray<string> =>
  tree.flatMap((branch) =>
    branch.type === "file" ? [] : [branch.path, ...foldersIn(branch.children)],
  )
