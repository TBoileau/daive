import { Folder, GitBranch, GitFork, type LucideIcon as Lucide } from "lucide-react"
import { useT } from "../internal/i18n.tsx"
import { ComponentsMessages } from "../messages.ts"
import { RadioGroup } from "../primitives/RadioGroup.tsx"

/** Where a run works: the folder itself, a copy of its own, or the copy of a branch. */
export type RunPlace = "folder" | "isolated" | "branch"

const PLACES = [
  { place: "folder", word: "placeFolder", help: "placeFolderHelp", icon: Folder },
  { place: "isolated", word: "placeIsolated", help: "placeIsolatedHelp", icon: GitFork },
  { place: "branch", word: "placeBranch", help: "placeBranchHelp", icon: GitBranch },
] as const satisfies ReadonlyArray<{
  readonly place: RunPlace
  readonly word: string
  readonly help: string
  readonly icon: Lucide
}>

export interface PlacePickerProps {
  readonly value: RunPlace
  readonly onChange: (place: RunPlace) => void
  /** The branch a run on it would be on; without one, that place is not offered. */
  readonly branch?: string | undefined
  /** Why a run has no copy of its own here: the folder is not a repository. */
  readonly notIsolated?: string | undefined
  readonly disabled?: boolean | undefined
  readonly "aria-label"?: string | undefined
  readonly className?: string | undefined
}

/** Where a run works in its workspace. */
export const PlacePicker = ({
  value,
  onChange,
  branch,
  notIsolated,
  disabled,
  className,
  ...aria
}: PlacePickerProps) => {
  const t = useT(ComponentsMessages)
  const places = PLACES.filter(({ place }) => place !== "branch" || branch !== undefined)
  return (
    <RadioGroup
      variant="cards"
      columns={places.length === 3 ? 3 : 2}
      value={value}
      onChange={onChange}
      disabled={disabled}
      aria-label={aria["aria-label"] ?? t("place")}
      className={className}
      options={places.map(({ place, word, help, icon }) => ({
        value: place,
        label: t(word),
        description: place === "branch" ? branch : t(help),
        icon,
        disabledReason: place === "folder" ? undefined : notIsolated,
      }))}
    />
  )
}
