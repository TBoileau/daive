import { literal } from "@daive/sdk/i18n"
import type { SchemaField } from "@daive/sdk/schema"
import { defineStore, type ReadField, storeFieldsOf, storeValueOf } from "@daive/sdk/work"
import { type Item, isToRepair, itemHref, type OwnStore, storeHref } from "./item.ts"
import { StoresMessages } from "./messages.ts"

const words = StoresMessages.text

/** No field of mine can be called that: a name holds no `$`. */
export const FITS = "$fits"

/** A store among those of Daive: `stores.contacts`. */
export const storeIdOf = (id: string) => `stores.${id}`

/** What a field is filtered by, as its type says; nothing for what has no one value. */
const filterOf = (field: SchemaField): ReadonlyArray<ReadField<Item>> =>
  storeFieldsOf(field).map((filter) => ({
    ...filter,
    read: ({ values }) =>
      storeValueOf(
        filter.type,
        Object.hasOwn(values, filter.name) ? values[filter.name] : undefined,
      ),
  }))

/** A store of mine, for its page and for the rest of Daive. */
export const storeOf = (id: string, { name, one, icon, fields }: OwnStore) =>
  defineStore<Item>({
    id: storeIdOf(id),
    name: literal(name),
    one: literal(one.trim() || name),
    // `@store/contacts/…`: see `serveOwnStores`.
    prefix: null,
    icon,
    place: "isolated",
    href: storeHref(id),
    fields: [
      ...fields.flatMap(filterOf),
      { name: FITS, label: words("fits"), type: "boolean", read: (item) => !isToRepair(item) },
      { name: "$added", label: words("added"), type: "date", read: (item) => item.createdAt },
      { name: "$changed", label: words("changed"), type: "date", read: (item) => item.updatedAt },
    ],
    belongs: fields.filter(({ type }) => type.kind === "choice").map((field) => field.name),
    item: (item) => ({ id: item.id, title: item.title, href: itemHref(id, item.id) }),
    views: [{ id: `${storeIdOf(id)}.all`, name: words("viewAll"), conditions: [] }],
  })
