import { Base64 } from "effect/encoding"
import { IMAGE_TYPES, type SessionImage } from "../../shared/sessions.ts"

/** In base64, a third more: what `SessionImage` takes. */
const LARGEST = 5_000_000

const typeOf = (file: File) => IMAGE_TYPES.find((type) => type === file.type)

/** Why Claude cannot be given a file; `null` when it can. */
export const refusalOf = (file: File): "imageRefused" | "imageTooBig" | null =>
  typeOf(file) === undefined ? "imageRefused" : file.size > LARGEST ? "imageTooBig" : null

export interface PickedImage extends SessionImage {
  readonly name: string
}

export const readImage = async (file: File): Promise<PickedImage> => {
  const bytes = new Uint8Array(await file.arrayBuffer())
  return { type: typeOf(file) ?? "image/png", data: Base64.encode(bytes), name: file.name }
}
