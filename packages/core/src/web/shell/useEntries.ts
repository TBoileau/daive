import { useAtomValue } from "@effect/atom-react"
import { useApp } from "./app.ts"

/** All that the navigation of Daive leads to. */
export const useEntriesOfDaive = () =>
  useAtomValue(useApp().navigation).flatMap(({ entries }) => entries)
