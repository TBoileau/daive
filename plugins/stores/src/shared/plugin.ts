import { definePlugin, Failure, FileProblems, reads, WasVersion, writes } from "@daive/sdk/plugin"
import type { SchemaFields } from "@daive/sdk/schema"
import { Schema } from "effect"
import { Rpc, RpcGroup } from "effect/rpc"
import { Item, OwnStore, Values } from "./item.ts"
import { StoresMessages } from "./messages.ts"

const inStore = { store: Schema.String }
const byId = { ...inStore, id: Schema.String }

/** What an event says of its item. `values` is given to what starts, no condition is put on it. */
const SAID: SchemaFields = [
  { name: "store", label: "Store", required: true, type: { kind: "text" } },
  { name: "id", label: "Item", required: true, type: { kind: "text" } },
  { name: "title", label: "Title", required: true, type: { kind: "text" } },
  { name: "values", label: "Values", required: true, type: { kind: "json" } },
]

export const ListedStore = Schema.Struct({
  ...OwnStore.fields,
  id: Schema.String,
  file: Schema.String,
  version: Schema.String,
  count: Schema.Number,
  toRepair: Schema.Number,
})
export type ListedStore = typeof ListedStore.Type

/** The stores a person makes: each is a file of the project, its items stay on this computer. */
export const stores = definePlugin("stores", {
  name: StoresMessages.text("stores"),
  description: StoresMessages.text("description"),
  events: {
    added: { title: StoresMessages.text("eventAdded"), data: SAID },
    changed: {
      title: StoresMessages.text("eventChanged"),
      data: [
        ...SAID,
        { name: "fields", label: "Fields that changed", required: true, type: { kind: "text" } },
      ],
    },
    removed: { title: StoresMessages.text("eventRemoved"), data: SAID },
  },
  rpcs: RpcGroup.make(
    Rpc.make("ListStores", {
      success: Schema.Struct({ stores: Schema.Array(ListedStore), problems: FileProblems }),
    }).pipe(
      reads(
        "The stores I made, with their fields, how many items each has and how many no longer fit, and the files that are wrong.",
        "describe",
      ),
    ),
    Rpc.make("SaveStore", {
      payload: {
        /** `null` for a new one. */
        id: Schema.NullOr(Schema.String),
        was: WasVersion,
        store: OwnStore,
      },
      success: Schema.String,
      error: Failure,
    }).pipe(
      writes(
        "Creates a store, or replaces what it is. Gives its id. `icon` is the name of a lucide icon, `title` the name of the field an item is called by. Items keep their values whatever the fields become.",
      ),
    ),
    Rpc.make("RemoveStore", {
      payload: { id: Schema.String, items: Schema.Number },
      error: Failure,
    }).pipe(
      writes(
        "Removes a store and its items, for good. `items` is how many go with it, as ListStores counts them: say it to the person first.",
        "remove",
      ),
    ),
    Rpc.make("ListItems", {
      payload: inStore,
      success: Schema.Array(Item),
      error: Failure,
    }).pipe(
      reads(
        "The items of a store, the last added first. `problems` and `leftovers` say what no longer fits its fields.",
        "list",
      ),
    ),
    Rpc.make("AddItem", {
      payload: { ...inStore, values: Values },
      success: Schema.String,
      error: Failure,
    }).pipe(writes("Adds an item, with a value for each field by its name. Gives its id.", "add")),
    Rpc.make("ChangeItem", {
      payload: { ...byId, was: Schema.Number, values: Values },
      error: Failure,
    }).pipe(
      writes(
        "Changes the fields `values` names, `null` to empty one. `was` is the version of the item that was read.",
        "change",
      ),
    ),
    Rpc.make("RemoveItem", { payload: byId, error: Failure }).pipe(
      writes("Removes an item, for good.", "remove"),
    ),
    Rpc.make("RepairField", {
      payload: {
        ...inStore,
        /** `null` for every item. */
        item: Schema.NullOr(Schema.String),
        from: Schema.String,
        to: Schema.NullOr(Schema.String),
      },
      success: Schema.Number,
      error: Failure,
    }).pipe(
      writes(
        "Puts what items hold under `from`, a name no field has any more, in the field `to` where it is empty and the value fits; `to` null removes it. For one `item`, or for all with null. Gives how many changed.",
        "change",
      ),
    ),
  ),
})
