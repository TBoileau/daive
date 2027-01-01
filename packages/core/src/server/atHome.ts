import { homedir } from "node:os"

/** A path as it is typed, its `~` for my home folder. */
export const atHome = (path: string) => path.replace(/^~(?=$|[/\\])/, homedir())
