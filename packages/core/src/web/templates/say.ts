import { createContext } from "react"

/** Says something in the session a template is shown in, and whether it was heard. */
export type Say = (text: string) => Promise<boolean>
/** `null` anywhere but in a session. */
export const SayContext = createContext<Say | null>(null)
