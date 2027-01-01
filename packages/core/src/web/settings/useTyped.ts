import { useState } from "react"

/**
 * What I do over `saved`: shown at once, and kept until what the server gives holds it, or until it
 * could not be saved.
 */
export const useTyped = <A>(saved: A, save: (value: A) => Promise<boolean>) => {
  const [mine, setMine] = useState<{ readonly value: A; readonly over?: A } | null>(null)
  const typing = mine !== null && !("over" in mine)
  const passed = mine !== null && "over" in mine && mine.over !== saved
  // Forgotten for good: `saved` may come back to what it was.
  if (passed) setMine(null)
  const shown = mine === null || passed ? saved : mine.value
  return {
    shown,
    /** Not saved yet. */
    typing,
    type: (value: A) => setMine({ value }),
    discard: () => setMine(null),
    /** Whether it was saved. */
    save: async (value: A) => {
      setMine({ value, over: saved })
      const done = await save(value)
      if (!done) setMine(null)
      return done
    },
  }
}
