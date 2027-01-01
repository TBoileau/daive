import type { KeyboardEvent } from "react"

/**
 * Whether a key belongs to the input method (an accent, a kana). Safari sends the Enter that ends a
 * composition after its end, with the code 229 as only sign.
 */
export const isComposing = (event: KeyboardEvent): boolean =>
  event.nativeEvent.isComposing || event.keyCode === 229
