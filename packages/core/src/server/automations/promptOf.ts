import type { WorkItem } from "@daive/sdk/server"
import type { Schema } from "effect"
import type { Happening } from "../../shared/automations.ts"
import { tagged } from "../claude/tagged.ts"

const json = (value: unknown) => JSON.stringify(value, null, 2)
const isEmpty = (value: object) => Object.keys(value).length === 0

/** What an agent is told besides its instructions: why it runs, on what, and with what. */
export const promptOf = ({
  event,
  item,
  about,
  inputs,
  variables,
}: {
  readonly event: Happening | null
  readonly item: WorkItem | null
  /** All there is to know of the item. */
  readonly about: string | null
  readonly inputs: Readonly<Record<string, Schema.Json>>
  readonly variables: Readonly<Record<string, Schema.Json>>
}) =>
  [
    event === null
      ? "You were started: do what your instructions say."
      : `This happened: ${event.type}\n\n${tagged("event", json({ title: event.title, data: event.data }))}`,
    item === null
      ? null
      : `You work on this item of ${item.store}, whose id is ${item.id}:\n\n${tagged("item", about ?? json({ title: item.title, ...item.values }))}`,
    isEmpty(inputs) ? null : `You were started with:\n\n${tagged("inputs", json(inputs))}`,
    isEmpty(variables)
      ? null
      : `The variables of the project, for what your instructions name:\n\n${tagged("variables", json(variables))}`,
  ]
    .filter((part) => part !== null)
    .join("\n\n")
