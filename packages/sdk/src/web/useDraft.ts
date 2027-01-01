import { useState } from "react"

interface Kept<A, V> {
  readonly value: A
  readonly on: V
  /** Once saved: the version shown then, until the one that holds the change is read. */
  readonly over?: V
  /** Saved while I was typing: what I type now is over the version that holds it. */
  readonly behind?: V
}

const byText = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/**
 * What I change of something saved, whose `version` changes each time it does. It follows what is
 * saved until I change it, then stays mine and remembers the version it was made on.
 */
export const useDraft = <A, V>(saved: A, version: V, same: (a: A, b: A) => boolean = byText) => {
  const [kept, setKept] = useState<Kept<A, V> | null>(null)
  const [discards, setDiscards] = useState(0)
  const mine = kept?.over !== undefined && kept.over !== version ? null : kept
  const dirty = mine !== null && mine.over === undefined && !same(mine.value, saved)
  const isBehind = mine?.behind === undefined || mine.behind === version
  const on = dirty && isBehind ? mine.on : version
  return {
    value: mine === null ? saved : mine.value,
    dirty,
    on,
    change: (value: A) => setKept({ value, on }),
    discard: () => {
      setKept(null)
      setDiscards((count) => count + 1)
    },
    /** The `key` of a field that holds more than `value`, as a text that does not read yet. */
    discards,
    /** To call once `value` is saved: what is then read takes its place. */
    settle: (value: A) =>
      setKept((now) =>
        now === null
          ? null
          : now.value === value
            ? { ...now, over: version }
            : { ...now, behind: version },
      ),
  }
}
