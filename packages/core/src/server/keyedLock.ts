import { type Effect, Semaphore } from "effect"

/** One thing at a time for each key; nothing waits for what another key does. */
export const keyedLock = () => {
  const locks = new Map<string, Semaphore.Semaphore>()
  return (key: string) =>
    <A, E, R>(effect: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> => {
      const lock = locks.get(key) ?? Semaphore.makeUnsafe(1)
      locks.set(key, lock)
      return lock.withPermit(effect)
    }
}
