import type { EventType } from "../../shared/automations.ts"

export const taking = (path: string) => `{{${path}}}`

/**
 * What an event gives to take. One about an item says its fields to the conditions, not in what it
 * carries: what starts is given the item itself.
 */
export const pathsOf = (type: EventType | undefined): ReadonlyArray<string> => [
  "title",
  "href",
  ...(type === undefined || type.store !== null
    ? []
    : type.fields.map(({ name }) => `data.${name}`)),
]
