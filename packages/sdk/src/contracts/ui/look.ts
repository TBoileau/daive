import type { ButtonColorName, LucideIcon, Size, Tint, Tone } from "@daive/ui/types"
import { Schema } from "effect"
import { Text } from "../../i18n/index.ts"

/**
 * The words the contracts use to say how something looks. They are the UI kit's own types: a
 * contract names a tone or a tint, the kit knows what it is drawn with.
 */
export type { ButtonColorName, LucideIcon, Size, Tint, Tone }

/** Any component that takes a `className` is an icon: a lucide icon, most of the time. */
export type IconComponent = LucideIcon

/** What a button shows: its label and its icon (`both`, the default), or one of them alone. */
export const ButtonDisplay = Schema.Literals(["both", "label", "icon"])
export type ButtonDisplay = typeof ButtonDisplay.Type

/**
 * How a button that starts an action looks. `icon` is a lucide icon's name (`git-branch`) and
 * `color` a button color of the theme (`sky`), both by name: a name this version does not know is
 * drawn as the default, never refused.
 */
export const ButtonLook = Schema.Struct({
  label: Schema.optionalKey(Text),
  icon: Schema.optionalKey(Schema.String),
  color: Schema.optionalKey(Schema.String),
  display: Schema.optionalKey(ButtonDisplay),
})
export type ButtonLook = typeof ButtonLook.Type

/** The look of a kind of thing wherever it is listed: an icon, and the tint of its tile. */
export interface KindLook {
  readonly icon: IconComponent
  readonly tint?: Tint | undefined
}

/** The look of a stage: an icon whose shape tells it apart, and its tone. */
export interface StageLook {
  readonly icon: IconComponent
  readonly tone?: Tone | undefined
}
