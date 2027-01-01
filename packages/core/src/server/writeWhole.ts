import { Effect, type FileSystem } from "effect"

/** Whole or not at all: a file is never left half written. */
export const writeWhole = (fs: FileSystem.FileSystem, file: string, content: string) =>
  fs.writeFileString(`${file}.new`, content).pipe(Effect.andThen(fs.rename(`${file}.new`, file)))
